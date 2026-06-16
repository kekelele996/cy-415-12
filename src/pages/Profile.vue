<template>
  <section v-if="currentUser" class="page profile-page">
    <div class="page-heading">
      <div>
        <p class="eyebrow">个人中心</p>
        <h1>资料越完整，交换越容易达成</h1>
      </div>
    </div>

    <div class="profile-layout">
      <form class="profile-form" @submit.prevent="save">
        <label>
          本地模拟登录
          <select v-model="selectedUserId" @change="switchUser">
            <option v-for="user in users" :key="user.id" :value="user.id">
              {{ user.nickname }} · {{ user.location }}
            </option>
          </select>
        </label>
        <AvatarUploader v-model="form.avatar" />
        <label>
          昵称
          <input v-model="form.nickname" />
        </label>
        <label>
          电话
          <input v-model="form.phone" />
        </label>
        <label>
          常用地点
          <input v-model="form.location" />
        </label>
        <button class="primary-button" type="submit">保存资料</button>
      </form>

      <div class="profile-side">
        <UserBrief :user="{ ...currentUser, ...form }" />
        <div class="stats-row">
          <span>发布 {{ myItems.length }}</span>
          <span>可交换 {{ availableCount }}</span>
          <span>已过期 {{ expiredCount }}</span>
          <span>信用 {{ currentUser.credit_score }}</span>
        </div>
      </div>
    </div>

    <section class="my-items">
      <h2>我发布的物品</h2>
      <div v-if="activeItems.length" class="waterfall waterfall--compact">
        <ItemCard
          v-for="item in activeItems"
          :key="item.id"
          :item="item"
          :owner="currentUser"
        />
      </div>
      <EmptyState v-else title="还没有发布物品" description="发布一件闲置后会出现在这里" mark="物" />
    </section>

    <section v-if="expiredItems.length" class="expired-items">
      <div class="section-header">
        <h2>已过期物品 <span class="count-badge">{{ expiredItems.length }}</span></h2>
        <p class="section-subtitle">可重新上架或清理</p>
      </div>
      <div class="expired-list">
        <div v-for="item in expiredItems" :key="item.id" class="expired-card">
          <RouterLink class="expired-card__link" :to="`/item/${item.id}`">
            <div class="expired-card__body">
              <div class="expired-card__title">{{ item.title }}</div>
              <div class="expired-card__meta">
                <span>{{ item.category }}</span>
                <span>{{ formatCondition(item.condition) }}</span>
                <span>{{ item.location }}</span>
              </div>
            </div>
          </RouterLink>
          <div class="expired-card__actions">
            <select class="renew-select" v-model="renewValidityMap[item.id]">
              <option v-for="option in VALIDITY_OPTIONS" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <button class="primary-button primary-button--sm" type="button" @click="handleRenew(item.id)">
              重新上架
            </button>
            <button class="danger-button danger-button--sm" type="button" @click="handleDelete(item.id)">
              删除
            </button>
          </div>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch, watchEffect } from 'vue';
import { RouterLink } from 'vue-router';

import AvatarUploader from '@/components/common/AvatarUploader.vue';
import EmptyState from '@/components/common/EmptyState.vue';
import ItemCard from '@/components/common/ItemCard.vue';
import UserBrief from '@/components/common/UserBrief.vue';
import { DEFAULT_VALIDITY_DAYS, ItemStatus, VALIDITY_OPTIONS, type ValidityDays } from '@/constants/item';
import { FORM_MESSAGES } from '@/constants/messages';
import { useAuth } from '@/hooks/useAuth';
import { useItemStore } from '@/stores/itemStore';
import { formatCondition } from '@/utils/formatters';

const { currentUser, users, login, updateProfile } = useAuth();
const itemStore = useItemStore();
const selectedUserId = ref('');

const form = reactive({
  nickname: '',
  avatar: '',
  phone: '',
  location: '',
});

const renewValidityMap = reactive<Record<string, ValidityDays>>({});

watchEffect(() => {
  if (currentUser.value) {
    selectedUserId.value = currentUser.value.id;
    form.nickname = currentUser.value.nickname;
    form.avatar = currentUser.value.avatar;
    form.phone = currentUser.value.phone;
    form.location = currentUser.value.location;
  }
});

watch(
  () => users.value.length,
  () => {
    if (!selectedUserId.value && currentUser.value) {
      selectedUserId.value = currentUser.value.id;
    }
  },
);

const myItems = computed(() => (currentUser.value ? itemStore.myItems(currentUser.value.id) : []));
const activeItems = computed(() => (currentUser.value ? itemStore.activeMyItems(currentUser.value.id) : []));
const expiredItems = computed(() => (currentUser.value ? itemStore.expiredMyItems(currentUser.value.id) : []));
const availableCount = computed(() => myItems.value.filter((item) => item.status === ItemStatus.AVAILABLE).length);
const expiredCount = computed(() => expiredItems.value.length);

watch(
  expiredItems,
  (items) => {
    items.forEach((item) => {
      if (!(item.id in renewValidityMap)) {
        renewValidityMap[item.id] = DEFAULT_VALIDITY_DAYS;
      }
    });
  },
  { immediate: true },
);

const save = async () => {
  await updateProfile({ ...form });
};

const switchUser = async () => {
  if (selectedUserId.value) {
    await login(selectedUserId.value);
  }
};

const handleRenew = async (itemId: string) => {
  const confirmed = window.confirm(FORM_MESSAGES.renewConfirm);
  if (!confirmed) return;
  const validity = renewValidityMap[itemId] ?? DEFAULT_VALIDITY_DAYS;
  await itemStore.renew(itemId, validity);
};

const handleDelete = async (itemId: string) => {
  const confirmed = window.confirm(FORM_MESSAGES.deleteConfirm);
  if (!confirmed) return;
  await itemStore.remove(itemId);
};
</script>
