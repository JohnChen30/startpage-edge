/**
 * 搜索引擎 store
 *
 * 引擎列表可以增删排序，但必须始终存在至少 1 个引擎，
 * 且 defaultEngineId 必须指向已存在的引擎。
 */
import { createStore } from 'zustand/vanilla';
import {
  BUILTIN_ENGINE_SYNC_VERSION,
  BUILTIN_ENGINES,
  DEFAULT_ENGINE_ID,
  ENGINE_LIMITS,
  STORAGE_KEYS,
} from '../lib/defaults';
import { readRaw, subscribeKey, writeRaw } from '../lib/storage';
import {
  assignOrder,
  dedupeByUrl,
  isEngineArray,
  isFiniteNumber,
  isValidUrlTemplate,
  migrateEngines,
  reindexOrder,
} from '../lib/validate';
import { settingsStore } from './settings';
import type { Result, SearchEngine } from '../types';

export interface EnginesState {
  engines: SearchEngine[];
  ready: boolean;
  init(): Promise<void>;
  current(): SearchEngine | undefined;
  byId(id: string): SearchEngine | undefined;
  add(input: {
    name: string;
    urlTemplate: string;
    icon?: string;
  }): Promise<Result<SearchEngine>>;
  update(
    id: string,
    patch: Partial<Pick<SearchEngine, 'name' | 'urlTemplate' | 'icon'>>,
  ): Promise<Result<void>>;
  remove(id: string): Promise<Result<void>>;
  move(id: string, direction: -1 | 1): Promise<void>;
  reorder(orderedIds: string[]): Promise<void>;
  /**
   * 一次性提交「可见区顺序 + 隐藏区顺序」。
   *
   * 设置面板的拖拽排序与「拖过分隔线隐藏 / 拖回可见区显示」是同一个手势，
   * 落库必须是**一次写入** —— 分成 reorder + setHidden 两次写，
   * 中间态会被 storage 订阅回灌，拖拽过程中列表会闪一下。
   */
  arrange(visibleIds: string[], hiddenIds: string[]): Promise<void>;
  /** 单个引擎的隐藏状态（内置引擎的唯一「下线」方式） */
  setHidden(id: string, hidden: boolean): Promise<void>;
  setDefault(id: string): Promise<void>;
  reset(): Promise<void>;
  applyFromStorage(raw: unknown): void;
}

function persist(engines: SearchEngine[]): Promise<unknown> {
  // 传入数组已是期望顺序，按下标赋 order
  return writeRaw('sync', STORAGE_KEYS.engines, assignOrder(engines));
}

/**
 * 把当前内置引擎的最新定义同步进已有列表。
 *
 * 规则：
 *   · 已存在的内置引擎（builtin === true）
 *       → 刷新 urlTemplate 与 icon；**保留**用户改过的名称与自定义排序。
 *   · 代码里已下线、但用户列表里还留着的内置引擎
 *       → 移除（判定依据是 builtin === true 且 id 不在 BUILTIN_ENGINES 里）。
 *   · 列表中缺失的内置引擎 → 追加到末尾。
 *   · 用户自建的引擎（id 为 custom-*，builtin 非 true）→ 完全不动。
 *
 * 为什么要刷新 / 移除而不是「只补缺失」：上一版只做追加，结果改了内置引擎的
 * URL 模板后老用户看不到新值，下线了引擎也删不掉 —— 改了等于没改。
 */
function syncBuiltins(list: SearchEngine[]): SearchEngine[] {
  const def = new Map(BUILTIN_ENGINES.map((e) => [e.id, e]));
  let changed = false;

  const kept: SearchEngine[] = [];
  for (const e of list) {
    const latest = e.builtin ? def.get(e.id) : undefined;

    // 内置引擎但代码里已下线 → 丢弃
    if (e.builtin && !latest) {
      changed = true;
      continue;
    }

    if (!latest) {
      kept.push(e); // 用户自建引擎，原样保留
      continue;
    }

    if (e.urlTemplate === latest.urlTemplate && e.icon === latest.icon) {
      kept.push(e);
      continue;
    }
    changed = true;
    kept.push({ ...e, urlTemplate: latest.urlTemplate, icon: latest.icon });
  }

  const have = new Set(kept.map((e) => e.id));
  const missing = BUILTIN_ENGINES.filter((e) => !have.has(e.id)).map((e) =>
    structuredClone(e),
  );
  if (missing.length) changed = true;

  // 未发生任何变化时原样返回，避免无意义地整表写回 storage
  return changed ? assignOrder([...kept, ...missing]) : list;
}

export const enginesStore = createStore<EnginesState>((set, get) => ({
  engines: structuredClone(BUILTIN_ENGINES),
  ready: false,

  async init() {
    const raw = await readRaw<unknown>('sync', STORAGE_KEYS.engines);
    const loaded = isEngineArray(raw)
      ? raw
      : (migrateEngines(raw) ?? structuredClone(BUILTIN_ENGINES));

    // ── 内置引擎同步 ──
    // 老用户 storage 里是旧版引擎表，格式合法就会被原样采用，
    // 因此新增引擎、以及改动已有内置引擎的 URL / Logo 都不会自动生效。
    // 用版本号做一次性同步（见 defaults.ts 的 BUILTIN_ENGINE_SYNC_VERSION）。
    const syncedVersion = await readRaw<number>('sync', STORAGE_KEYS.builtinEngines);
    const needSync =
      !isFiniteNumber(syncedVersion) || syncedVersion < BUILTIN_ENGINE_SYNC_VERSION;
    const base = reindexOrder(loaded);
    const engines = needSync ? syncBuiltins(base) : base;

    set({ engines, ready: true });

    if (needSync) {
      // 先落版本号：万一 persist 抛异常（例如配额超限），下一轮启动
      // 也只是重跑一次幂等的同步，不会把列表改坏。
      await writeRaw('sync', STORAGE_KEYS.builtinEngines, BUILTIN_ENGINE_SYNC_VERSION);
      await persist(engines);
    }

    // 修正悬空的 defaultEngineId
    const settings = settingsStore.getState().settings;
    if (!get().byId(settings.defaultEngineId)) {
      await settingsStore
        .getState()
        .setDefaultEngine(get().engines[0]?.id ?? DEFAULT_ENGINE_ID);
    }
  },

  current() {
    const { settings } = settingsStore.getState();
    const target = get().byId(settings.defaultEngineId);
    // 默认引擎被隐藏时，回车仍要能搜：顺延到第一个可见引擎
    if (target && !target.hidden) return target;
    return get().engines.find((e) => !e.hidden) ?? get().engines[0];
  },

  byId(id) {
    return get().engines.find((e) => e.id === id);
  },

  async add(input) {
    const name = input.name.trim();
    const template = input.urlTemplate.trim();
    if (!name) return { ok: false, error: '名称不能为空' };
    if (!isValidUrlTemplate(template)) {
      return { ok: false, error: 'URL 模板必须包含 %s 且为 http(s) 地址' };
    }
    if (get().engines.length >= ENGINE_LIMITS.max) {
      return { ok: false, error: `最多只能添加 ${ENGINE_LIMITS.max} 个引擎` };
    }
    // 同名或同模板视为重复
    if (get().engines.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `已存在同名引擎「${name}」` };
    }
    if (get().engines.some((e) => e.urlTemplate === template)) {
      return { ok: false, error: '已存在使用相同 URL 模板的引擎' };
    }

    const engine: SearchEngine = {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      urlTemplate: template,
      icon: input.icon || 'globe',
      order: get().engines.length,
    };
    const engines = [...get().engines, engine];
    set({ engines });
    await persist(engines);
    return { ok: true, value: engine };
  },

  async update(id, patch) {
    const target = get().byId(id);
    if (!target) return { ok: false, error: '引擎不存在' };
    // 内置引擎的名称 / URL / 图标由版本同步统一维护，
    // 界面上也不提供入口；这里再挡一层，避免其它调用路径改出「半自定义」状态。
    if (target.builtin) {
      return { ok: false, error: '内置引擎不可修改，如需自定义请新建引擎' };
    }
    if (patch.urlTemplate !== undefined) {
      if (!isValidUrlTemplate(patch.urlTemplate)) {
        return { ok: false, error: 'URL 模板必须包含 %s 且为 http(s) 地址' };
      }
      const dup = get().engines.some(
        (e) => e.id !== id && e.urlTemplate === patch.urlTemplate,
      );
      if (dup) return { ok: false, error: '已存在使用相同 URL 模板的引擎' };
    }
    const engines = get().engines.map((e) => (e.id === id ? { ...e, ...patch } : e));
    set({ engines });
    await persist(engines);
    return { ok: true, value: undefined };
  },

  async remove(id) {
    // 内置引擎不允许删除：删掉之后排序、隐藏状态、是否默认这些用户设置
    // 都会随「重新同步内置表」被抹平，等于把一次误操作变成不可恢复。
    // 想让它从起始页消失，请用设置里的拖拽把它移到分割线下方（隐藏）。
    if (get().byId(id)?.builtin) {
      return { ok: false, error: '内置引擎不能删除，可拖到分割线下方隐藏' };
    }
    if (get().engines.length <= ENGINE_LIMITS.min) {
      return { ok: false, error: '至少需要保留 1 个搜索引擎' };
    }
    const engines = get().engines.filter((e) => e.id !== id);
    set({ engines: reindexOrder(engines) });
    await persist(get().engines);

    // 删掉的是当前默认引擎，顺移到第一个
    if (settingsStore.getState().settings.defaultEngineId === id) {
      await settingsStore.getState().setDefaultEngine(get().engines[0].id);
    }
    return { ok: true, value: undefined };
  },

  async move(id, direction) {
    const sorted = [...get().engines].sort((a, b) => a.order - b.order);
    const index = sorted.findIndex((e) => e.id === id);
    if (index < 0) return;
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    // 交换后数组顺序即期望顺序，按下标重赋 order
    [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
    set({ engines: assignOrder(sorted) });
    await persist(get().engines);
  },

  async reorder(orderedIds) {
    const map = new Map(get().engines.map((e) => [e.id, e]));
    const engines = orderedIds
      .map((id) => map.get(id))
      .filter((e): e is SearchEngine => Boolean(e));
    for (const e of get().engines) {
      if (!orderedIds.includes(e.id)) engines.push(e);
    }
    set({ engines: assignOrder(engines) });
    await persist(get().engines);
  },

  async arrange(visibleIds, hiddenIds) {
    const byId = new Map(get().engines.map((e) => [e.id, e]));
    const hiddenSet = new Set(hiddenIds);
    const ordered: SearchEngine[] = [];
    for (const id of [...visibleIds, ...hiddenIds]) {
      const engine = byId.get(id);
      if (!engine) continue;
      // 重建对象而不是就地改：zustand 的浅比较依赖引用变化
      ordered.push({ ...engine, hidden: hiddenSet.has(id) });
      byId.delete(id);
    }
    // 兜底：传进来的 id 漏了谁（理论上不会），原样接在末尾，避免引擎凭空消失
    for (const leftover of byId.values()) ordered.push(leftover);
    set({ engines: assignOrder(ordered) });
    await persist(get().engines);
  },

  async setHidden(id, hidden) {
    const target = get().byId(id);
    if (!target) return;
    const engines = get().engines.map((e) => (e.id === id ? { ...e, hidden } : e));
    set({ engines });
    await persist(engines);
    // 隐藏的正好是默认引擎 → 把默认位顺延给第一个可见引擎，
    // 否则起始页会出现「没有任何按钮是高亮态」的空窗。
    if (hidden && settingsStore.getState().settings.defaultEngineId === id) {
      const next = engines.find((e) => !e.hidden);
      if (next) await settingsStore.getState().setDefaultEngine(next.id);
    }
  },

  async setDefault(id) {
    if (!get().byId(id)) return;
    await settingsStore.getState().setDefaultEngine(id);
  },

  async reset() {
    set({ engines: structuredClone(BUILTIN_ENGINES) });
    await persist(get().engines);
    await settingsStore.getState().setDefaultEngine(DEFAULT_ENGINE_ID);
  },

  applyFromStorage(raw) {
    if (isEngineArray(raw)) set({ engines: reindexOrder(raw) });
  },
}));

export function watchEngines(): () => void {
  return subscribeKey(STORAGE_KEYS.engines, (value) => {
    enginesStore.getState().applyFromStorage(value);
  });
}

export { dedupeByUrl };
