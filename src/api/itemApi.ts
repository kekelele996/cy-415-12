import { DEFAULT_VALIDITY_DAYS, ItemCondition, ItemStatus, type ValidityDays } from '@/constants/item';
import type { Item, ItemDraft } from '@/models/item';

import { storage, STORAGE_KEYS } from '@/utils/storage';

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

const computeExpiresAt = (createdAt: string, validityDays: ValidityDays) =>
  addDays(new Date(createdAt), validityDays).toISOString();

const isItemExpired = (item: Item) => {
  if (item.status === ItemStatus.EXPIRED) return true;
  if (item.status !== ItemStatus.AVAILABLE) return false;
  return new Date(item.expires_at) <= new Date();
};

const seedItems: Item[] = [
  {
    id: 'item_camera',
    user_id: 'user_lin',
    title: '富士拍立得 Mini 旧机',
    description: '成色干净，附一包相纸，想换小型蓝牙音箱或桌面灯。',
    category: '数码',
    condition: ItemCondition.GOOD,
    images: [],
    status: ItemStatus.AVAILABLE,
    location: '杭州 · 西湖',
    created_at: new Date().toISOString(),
    validity_days: 15,
    expires_at: computeExpiresAt(new Date().toISOString(), 15),
  },
  {
    id: 'item_books',
    user_id: 'user_chen',
    title: '设计与产品书 6 本',
    description: '搬家清书柜，适合产品/视觉入门，接受换绿植、咖啡器具。',
    category: '书籍',
    condition: ItemCondition.LIKE_NEW,
    images: [],
    status: ItemStatus.AVAILABLE,
    location: '苏州 · 工业园',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    validity_days: 30,
    expires_at: computeExpiresAt(new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(), 30),
  },
  {
    id: 'item_chair',
    user_id: 'user_me',
    title: '可折叠露营椅',
    description: '去年买的，露营两次，有轻微使用痕迹，想换收纳盒。',
    category: '运动',
    condition: ItemCondition.GOOD,
    images: [],
    status: ItemStatus.AVAILABLE,
    location: '上海 · 徐汇',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    validity_days: 7,
    expires_at: computeExpiresAt(new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(), 7),
  },
  {
    id: 'item_lamp',
    user_id: 'user_lin',
    title: '木质小夜灯',
    description: '暖光，适合床头。已完成交换，保留记录用于状态展示。',
    category: '家居',
    condition: ItemCondition.LIKE_NEW,
    images: [],
    status: ItemStatus.EXCHANGED,
    location: '杭州 · 西湖',
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 90).toISOString(),
    validity_days: 15,
    expires_at: computeExpiresAt(new Date(Date.now() - 1000 * 60 * 60 * 90).toISOString(), 15),
  },
];

export const itemApi = {
  async list(): Promise<Item[]> {
    let items = await storage.get<Item[]>(STORAGE_KEYS.items, []);
    if (!items.length) {
      await storage.set(STORAGE_KEYS.items, seedItems);
      items = seedItems;
    }
    let hasExpired = false;
    const processed = items.map((item) => {
      if (!item.validity_days) {
        const migrated: Item = {
          ...item,
          validity_days: DEFAULT_VALIDITY_DAYS,
          expires_at: computeExpiresAt(item.created_at, DEFAULT_VALIDITY_DAYS),
        };
        hasExpired = hasExpired || isItemExpired(migrated);
        if (isItemExpired(migrated)) {
          migrated.status = ItemStatus.EXPIRED;
        }
        return migrated;
      }
      if (isItemExpired(item)) {
        hasExpired = true;
        return { ...item, status: ItemStatus.EXPIRED };
      }
      return item;
    });
    if (hasExpired) {
      await storage.set(STORAGE_KEYS.items, processed);
    }
    return processed;
  },

  async detail(id: string): Promise<Item | undefined> {
    const items = await this.list();
    return items.find((item) => item.id === id);
  },

  async create(draft: ItemDraft): Promise<Item> {
    const items = await this.list();
    const createdAt = new Date().toISOString();
    const validityDays = draft.validity_days ?? DEFAULT_VALIDITY_DAYS;
    const nextItem: Item = {
      ...draft,
      id: storage.createId('item'),
      status: draft.status ?? ItemStatus.AVAILABLE,
      created_at: createdAt,
      validity_days: validityDays,
      expires_at: draft.expires_at ?? computeExpiresAt(createdAt, validityDays),
    };
    await storage.set(STORAGE_KEYS.items, [nextItem, ...items]);
    return nextItem;
  },

  async update(id: string, patch: Partial<Item>): Promise<Item> {
    const items = await this.list();
    const current = items.find((item) => item.id === id);
    if (!current) throw new Error('物品不存在');
    const nextItem = { ...current, ...patch };
    if (patch.validity_days && !patch.expires_at) {
      nextItem.expires_at = computeExpiresAt(nextItem.created_at, patch.validity_days);
    }
    await storage.set(
      STORAGE_KEYS.items,
      items.map((item) => (item.id === id ? nextItem : item)),
    );
    return nextItem;
  },

  async setStatus(id: string, status: ItemStatus): Promise<Item> {
    return this.update(id, { status });
  },

  async renew(id: string, validityDays: ValidityDays): Promise<Item> {
    const items = await this.list();
    const current = items.find((item) => item.id === id);
    if (!current) throw new Error('物品不存在');
    const renewed: Item = {
      ...current,
      status: ItemStatus.AVAILABLE,
      validity_days: validityDays,
      created_at: new Date().toISOString(),
      expires_at: computeExpiresAt(new Date().toISOString(), validityDays),
    };
    await storage.set(
      STORAGE_KEYS.items,
      items.map((item) => (item.id === id ? renewed : item)),
    );
    return renewed;
  },

  async delete(id: string): Promise<void> {
    const items = await this.list();
    await storage.set(
      STORAGE_KEYS.items,
      items.filter((item) => item.id !== id),
    );
  },
};
