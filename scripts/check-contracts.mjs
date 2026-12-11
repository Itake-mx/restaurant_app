import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const memory = new Map();
const localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
  removeItem: (key) => memory.delete(key),
};

// Exercise the real services/stores without browser UI or network requests.
function load(file, dependencies = {}, globals = {}) {
  const exports = {};
  const source = readFileSync(file, 'utf8').replaceAll(
    'import.meta.env.VITE_API_URL', JSON.stringify('https://api.example.test'),
  ).replaceAll(
    'import.meta.env.VITE_GOOGLE_MAPS_KEY', JSON.stringify('test-key'),
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name) => name in dependencies ? dependencies[name] : require(name),
    FormData, File, Blob, localStorage, crypto, ...globals,
  });
  return exports;
}

const apiTypes = load('src/data/models/api/api.types.ts');
const axiosClient = load('src/service/api/axiosClient.ts', {
  '../../data/models/api/api.types': apiTypes,
  '../../store/auth.store': { useAuthStore: { getState: () => ({}) } },
  '../../config/auth.config': { isAccessTokenExpired: () => false },
}).default;
const axiosModule = { default: axiosClient, __esModule: true };
const requests = [];
axiosClient.defaults.adapter = async (config) => {
  requests.push(config);
  return {
    data: { data: { url: 'https://example.test/image.png' } },
    status: 201, statusText: 'Created', headers: {}, config,
  };
};
const { imagesService } = load('src/service/images.service.ts', {
  './api/axiosClient': axiosModule,
});
await imagesService.upload(new File(['image-bytes'], 'test.png', { type: 'image/png' }), 'general/test');
assert.ok(requests[0].data instanceof FormData);
assert.equal(await requests[0].data.get('file').text(), 'image-bytes');
assert.equal(requests[0].data.get('path'), 'general/test');
await axiosClient.post('/json-endpoint', { status: 'READY' });
assert.equal(requests[1].headers.getContentType(), 'application/json');
assert.equal(JSON.parse(requests[1].data).status, 'READY');
console.log('PASS: uploads retain file bytes; ordinary requests remain JSON');

const { orderService, OrderStatus } = load('src/service/order.service.ts', {
  './api/axiosClient': axiosModule,
});
const firstPage = Array.from({ length: 100 }, (_, index) => ({
  id: `order-${index}`, restaurantId: 'restaurant', status: OrderStatus.READY,
}));
const missedOrder = { id: 'old-pending', restaurantId: 'restaurant', status: OrderStatus.PENDING };
const cursors = [];
const signal = new AbortController().signal;
axiosClient.defaults.adapter = async (config) => {
  cursors.push(config.params.cursorId);
  assert.equal(config.params.activeOnly, true);
  assert.equal(config.signal, signal);
  return {
    data: { data: config.params.cursorId === undefined ? firstPage : [missedOrder] },
    status: 200, statusText: 'OK', headers: {}, config,
  };
};
const orders = await orderService.getByRestaurant('restaurant', undefined, signal);
assert.equal(orders.length, 101);
assert.ok(orders.some((order) => order.id === missedOrder.id));
assert.deepEqual(cursors, [undefined, 'order-99']);
console.log('PASS: pending orders past the first 100 records are retrieved');

const pagedRows = Array.from({ length: 101 }, (_, index) => ({ id: `order-${index}`, restaurantId: 'restaurant', status: OrderStatus.PENDING }));
let listCalls = 0;
axiosClient.defaults.adapter = async (config) => {
  listCalls++;
  const cursorIndex = config.params.cursorId ? pagedRows.findIndex((order) => order.id === config.params.cursorId) : -1;
  // The first row left the active set between requests. Its removal must not shift a numeric offset.
  const activeRows = pagedRows.filter((_, index) => index > cursorIndex && !(listCalls > 1 && index === 0));
  return { data: { data: activeRows.slice(0, config.params.limit) }, status: 200, statusText: 'OK', headers: {}, config };
};
const changingOrders = await orderService.getByRestaurant('restaurant', undefined, signal);
assert.ok(changingOrders.some((order) => order.id === 'order-100'));
assert.equal(new Set(changingOrders.map((order) => order.id)).size, changingOrders.length);
console.log('PASS: an order leaving the active set between pages cannot hide an older pending order');

const historicalPage = {
  items: [{ id: 'cancelled-order', restaurantId: 'restaurant', status: OrderStatus.CANCELLED }],
  total: 41, page: 3, pageSize: 20, totalPages: 3,
};
axiosClient.defaults.adapter = async (config) => {
  assert.equal(config.url, '/orders/restaurant/restaurant/history');
  assert.equal(config.signal, signal);
  assert.deepEqual({ ...config.params }, { search: 'Ana Pérez', status: 'CANCELLED', page: 3, limit: 20 });
  return { data: { data: historicalPage }, status: 200, statusText: 'OK', headers: {}, config };
};
assert.deepEqual(await orderService.getHistory('restaurant', { search: 'Ana Pérez', status: OrderStatus.CANCELLED, page: 3, pageSize: 20 }, signal), historicalPage);
console.log('PASS: history sends search, status and pagination to the dedicated endpoint and preserves page metadata');

const queryClient = load('src/config/query.client.config.ts').default;
const { queryKeys } = load('src/config/query.keys.ts');
const orderModule = load('src/service/order.service.ts', { './api/axiosClient': axiosModule });
const actions = load('src/utils/order.actions.ts', {
  '../service/order.service': orderModule,
});
for (const status of Object.values(OrderStatus)) {
  assert.equal(actions.canCancelOrder({ status }), ![OrderStatus.DELIVERED, OrderStatus.CANCELLED].includes(status));
}
assert.equal(actions.canCancelOrder({ status: 'UNKNOWN' }), false);
assert.equal(actions.requiresOnlineRefund({ paymentMethod: 'CARD', paymentStatus: 'PAID' }), true);
assert.equal(actions.requiresOnlineRefund({ paymentMethod: 'CARD_TERMINAL', paymentStatus: 'PAID' }), false);
const fullId = 'f0829fc6-1234-4321-8888-123456789012';
assert.equal(actions.shortOrderId(fullId), 'F0829F');
assert.equal(fullId.length, 36);
console.log('PASS: cancellation is available until delivery, excludes cancelled/unknown states, and preserves online refunds and short order IDs');

let cancellationOrder;
const cancellationRequests = [];
const { useOrders } = load('src/hooks/orders/use.orders.ts', {
  '@tanstack/react-query': {
    useQuery: () => ({ data: [], refetch: () => {} }),
    useQueryClient: () => queryClient,
    useMutation: options => ({ mutateAsync: options.mutationFn, isPending: false }),
  },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  '../../service/order.service': {
    ...orderModule,
    orderService: {
      getOne: async () => cancellationOrder,
      refund: async (id, data) => { cancellationRequests.push({ kind: 'refund', id, data }); },
      updateStatus: async (id, data) => { cancellationRequests.push({ kind: 'cancel', id, data }); },
    },
  },
  '../../store/app.store': { useAppStore: select => select({ activeRestaurant: { id: 'restaurant' } }) },
  '../../store/toast.store': { useToastStore: select => select({ addToast: () => {} }) },
  '../../store/socket.store': { useSocketStore: select => select({ isConnected: true }) },
  '../use.error.handler': { useErrorHandler: () => ({ handleError: () => {} }) },
  '../../config/query.keys': { queryKeys },
  '../../utils/order.cache.utils': { syncOrderInCache: () => {} },
  '../../utils/order.actions': actions,
}, { crypto: { randomUUID: () => 'refund-request-id' } });
const cancellationHook = useOrders();
for (const status of Object.values(OrderStatus)) {
  for (const [paymentMethod, paymentStatus] of [['CASH', 'PENDING'], ['CARD_TERMINAL', 'PAID'], ['CARD', 'PAID'], ['CARD', 'PENDING']]) {
    cancellationOrder = { id: 'order', restaurantId: 'restaurant', status, paymentMethod, paymentStatus };
    cancellationRequests.length = 0;
    if ([OrderStatus.DELIVERED, OrderStatus.CANCELLED].includes(status)) {
      await assert.rejects(cancellationHook.cancelOrder('order'), /orders.cancel_pending.unavailable/);
      assert.equal(cancellationRequests.length, 0);
    } else {
      await cancellationHook.cancelOrder('order');
      assert.equal(cancellationRequests.length, 1);
      const request = cancellationRequests[0];
      const onlineRefund = paymentMethod === 'CARD' && paymentStatus === 'PAID';
      assert.equal(request.kind, onlineRefund ? 'refund' : 'cancel');
      assert.equal(request.id, 'order');
      if (onlineRefund) assert.equal(request.data.requestId, 'refund-request-id');
      else assert.equal(request.data.status, OrderStatus.CANCELLED);
    }
  }
}
console.log('PASS: cancellation mutation rechecks the latest status, blocks delivered/cancelled orders and uses the correct payment workflow in every allowed state');
for (const type of ['PICKUP', 'DELIVERY']) {
  for (const status of Object.values(OrderStatus)) {
    assert.equal(actions.canCompletePickup({ type, status }), type === 'PICKUP' && status === 'READY');
  }
}
const pickupUtils = load('src/utils/pickup.utils.ts');
assert.equal(pickupUtils.normalizePickupCode(' abc234 '), 'ABC234');
assert.equal(pickupUtils.isValidPickupCode(' abc234 '), true);
for (const value of ['', 'ABC23', 'ABC2345', 'O0IL12']) assert.equal(pickupUtils.isValidPickupCode(value), false);
assert.equal(pickupUtils.formatPickupSchedule(null, 'es-MX'), null);
assert.equal(pickupUtils.formatPickupSchedule('invalid', 'es-MX'), null);
const pickupDate = '2026-10-23T17:00:00.000Z';
assert.equal(pickupUtils.formatPickupSchedule(pickupDate, 'es-MX'), new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(pickupDate)));
axiosClient.defaults.adapter = async (config) => {
  assert.equal(config.method, 'patch');
  assert.equal(config.url, '/orders/pickup-order/pickup/complete');
  assert.deepEqual(JSON.parse(config.data), { verificationCode: 'ABC234' });
  return { data: { data: { id: 'pickup-order', type: 'PICKUP', status: 'DELIVERED' } }, status: 200, statusText: 'OK', headers: {}, config };
};
assert.equal((await orderService.completePickup('pickup-order', 'ABC234')).status, 'DELIVERED');
console.log('PASS: pickup completion requires READY, validates code format, uses Mexico City schedule and the dedicated verification endpoint');

let copiedId;
let stopped = false;
const copyMessages = [];
const { default: OrderNumber } = load('src/components/common/OrderNumber.tsx', {
  'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
  '../../store/toast.store': { useToastStore: (select) => select({ addToast: (...args) => copyMessages.push(args) }) },
  '../../utils/order.actions': actions,
}, {
  navigator: { clipboard: { writeText: (value) => { copiedId = value; return Promise.resolve(); } } },
});
const copyButton = OrderNumber({ id: fullId });
await copyButton.props.onClick({ stopPropagation: () => { stopped = true; } });
assert.equal(copiedId, fullId);
assert.equal(stopped, true);
assert.equal(copyMessages[0][1], 'success');
console.log('PASS: order number copy handler copies the full UUID without opening the card');
const { syncOrderInCache } = load('src/utils/order.cache.utils.ts', {
  '../config/query.keys': { queryKeys },
  '../service/order.service': orderModule,
});
queryClient.setQueryData(queryKeys.orders.list('restaurant'), orders);
const historyKey = queryKeys.orders.history('restaurant', 'Ana', 'CANCELLED', 2, 20);
const otherHistoryKey = queryKeys.orders.history('other-restaurant', '', 'all', 1, 20);
queryClient.setQueryData(historyKey, historicalPage);
queryClient.setQueryData(otherHistoryKey, historicalPage);
syncOrderInCache(queryClient, 'restaurant', { ...missedOrder, status: OrderStatus.CANCELLED });
assert.equal(queryClient.getQueryData(queryKeys.orders.list('restaurant')).length, 100);
assert.equal(queryClient.getQueryData(queryKeys.orders.detail('restaurant', missedOrder.id)).status, OrderStatus.CANCELLED);
assert.equal(queryClient.getQueryState(historyKey).isInvalidated, true);
assert.equal(queryClient.getQueryState(otherHistoryKey).isInvalidated, false);
assert.deepEqual(queryClient.getQueryData(historyKey), historicalPage);
assert.notDeepEqual(historyKey, queryKeys.orders.history('restaurant', 'Ana', 'DELIVERED', 2, 20));
assert.notDeepEqual(historyKey, queryKeys.orders.history('restaurant', 'Ana', 'CANCELLED', 1, 20));
assert.notDeepEqual(historyKey, queryKeys.orders.history('restaurant', 'Luis', 'CANCELLED', 2, 20));
console.log('PASS: completed orders leave active lists while their detail stays current');
console.log('PASS: history filters/pages have separate caches and order events invalidate only their restaurant history');

const listeners = new Map();
let timer;
let disconnected = 0;
let retries = 0;
const socket = {
  active: true,
  connected: true,
  on: (event, callback) => listeners.set(event, callback),
  removeAllListeners: () => listeners.clear(),
  disconnect: () => { disconnected++; },
  connect: () => { retries++; },
  timeout: () => ({ emit: (_event, _restaurant, callback) => callback(null, { joined: true }) }),
};
const { useSocketStore } = load('src/store/socket.store.ts', {
  'socket.io-client': { io: () => socket },
  './auth.store': { useAuthStore: { getState: () => ({ accessToken: 'token', isAuthenticated: true }) } },
  '../config/auth.config': { isAccessTokenExpired: () => false },
  '../config/query.client.config': { default: queryClient, __esModule: true },
  '../config/query.keys': { queryKeys },
}, {
  setTimeout: (callback) => { timer = callback; return 1; },
  clearTimeout: () => { timer = undefined; },
});
useSocketStore.getState().connect('restaurant');
listeners.get('connect')();
assert.equal(useSocketStore.getState().isConnected, true);
listeners.get('connect_error')();
assert.equal(disconnected, 0);
assert.ok(listeners.has('newOrder'));
socket.active = false;
listeners.get('connect_error')();
timer();
assert.equal(retries, 1);
useSocketStore.getState().disconnect();
assert.equal(timer, undefined);
console.log('PASS: transient errors retain notification listeners; explicit disconnect cancels retries');

const { useAppStore } = load('src/store/app.store.ts');
const { useAuthStore } = load('src/store/auth.store.ts', {
  '../config/auth.config': { decodeExp: () => 9999999999 },
  './socket.store': { useSocketStore },
  './app.store': { useAppStore },
  '../config/query.client.config': { default: queryClient, __esModule: true },
});
useAuthStore.getState().setCredentials({ id: 'old-user' }, 'token', 'refresh');
useAppStore.getState().setActiveRestaurant({ id: 'old-restaurant' });
queryClient.setQueryData(['roles'], [{ name: 'restaurant_admin' }]);
queryClient.setQueryData(['restaurants', 'all'], [{ id: 'old-restaurant' }]);
useAuthStore.getState().logout();
useAuthStore.getState().setCredentials({ id: 'new-user' }, 'token', 'refresh');
assert.equal(queryClient.getQueryCache().getAll().length, 0);
assert.equal(useAppStore.getState().activeRestaurant, null);
console.log('PASS: switching accounts clears cached data and restaurant context');

let finishRefresh;
const axios = require('axios');
const { refreshTokens } = load('src/service/api/axiosClient.ts', {
  axios: {
    default: {
      create: (...args) => axios.create(...args),
      post: () => new Promise((resolve) => { finishRefresh = resolve; }),
    },
    __esModule: true,
  },
  '../../data/models/api/api.types': apiTypes,
  '../../store/auth.store': { useAuthStore },
  '../../config/auth.config': { isAccessTokenExpired: () => true },
});
const oldRefresh = refreshTokens();
useAuthStore.getState().logout();
useAuthStore.getState().setCredentials({ id: 'latest-user' }, 'latest-token', 'latest-refresh');
finishRefresh({ data: { data: { accessToken: 'stale-token', refreshToken: 'stale-refresh' } } });
await assert.rejects(oldRefresh, /Session changed/);
assert.equal(useAuthStore.getState().user.id, 'latest-user');
assert.equal(useAuthStore.getState().accessToken, 'latest-token');
console.log('PASS: late token refresh cannot restore a previous account or log out the new user');

const { isValidPreparationTime, initialPreparationTime } = load('src/config/preparation-time.config.ts');
for (const invalid of [0, 4, 5.5, 241, NaN]) assert.equal(isValidPreparationTime(invalid), false);
for (const valid of [5, 20, 240]) assert.equal(isValidPreparationTime(valid), true);
assert.equal(initialPreparationTime(0), 5);
assert.equal(initialPreparationTime(300), 240);
console.log('PASS: preparation times match backend bounds and normalize historical defaults');

for (const status of [OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.CANCELLED]) {
  const requested = { status, timeInMinutes: 25, note: 'Restaurant action' };
  const expectedStatus = status === OrderStatus.CONFIRMED ? OrderStatus.PREPARING : status;
  axiosClient.defaults.adapter = async config => {
    assert.equal(config.method, 'patch');
    assert.equal(config.url, '/orders/order-accept/status');
    assert.deepEqual(JSON.parse(config.data), { ...requested, status: expectedStatus });
    return { data: { data: { id: 'order-accept', status: expectedStatus } }, status: 200, statusText: 'OK', headers: {}, config };
  };
  assert.equal((await orderService.updateStatus('order-accept', requested)).status, expectedStatus);
  assert.equal(requested.status, status);
}
console.log('PASS: legacy acceptance requests send PREPARING, preserve preparation time/notes and leave other transitions unchanged');

const statisticsUtils = load('src/utils/statistics.utils.ts');
assert.equal(statisticsUtils.mexicoCityDate(new Date('2026-10-21T01:00:00Z')), '2026-10-20');
assert.equal(statisticsUtils.validDashboardRange('2026-10-01', '2026-10-21'), true);
assert.equal(statisticsUtils.validDashboardRange('2026-10-21', '2026-10-01'), false);
assert.equal(statisticsUtils.validDashboardRange('2026-02-30', '2026-03-05'), false);
assert.equal(statisticsUtils.validDashboardRange('2025-01-01', '2026-10-21'), false);
const sevenDays = statisticsUtils.dashboardDateRange('7');
assert.equal((Date.parse(sevenDays.endDate) - Date.parse(sevenDays.startDate)) / 86400000, 6);
const dashboardFixture = {
  summary: { totalRevenue: 300, deliveredOrders: 3, averageTicket: 100 },
  chart: [{ dailyEarnings: 50, ordersCount: 1, averageTicket: 50 }, { dailyEarnings: 250, ordersCount: 2, averageTicket: 125 }],
};
assert.equal(statisticsUtils.dashboardMetric(dashboardFixture, 'ticket').total, 100);
assert.equal(statisticsUtils.dashboardMetric(dashboardFixture, 'orders').values[1], 2);
const statsFilters = { restaurantId: 'restaurant', ...sevenDays, paymentMethod: 'CARD_TERMINAL' };
assert.notDeepEqual(queryKeys.statistics.resource('dashboard', statsFilters), queryKeys.statistics.resource('dashboard', { ...statsFilters, paymentMethod: 'CASH' }));
const statisticsRequests = [];
axiosClient.defaults.adapter = async (config) => {
  statisticsRequests.push(config);
  return { data: { data: config.url.includes('platform-debt') ? { debtAmount: -875 } : dashboardFixture }, status: 200, statusText: 'OK', headers: {}, config };
};
const { statisticsService } = load('src/service/statistics.service.ts', { './api/axiosClient': axiosModule });
await statisticsService.getDashboard(statsFilters, signal);
const debt = await statisticsService.getPlatformDebt('restaurant', signal);
assert.equal(statisticsRequests[0].params.paymentMethod, 'CARD_TERMINAL');
assert.equal(statisticsRequests[0].signal, signal);
assert.equal(statisticsRequests[1].params, undefined);
assert.equal(debt.debtAmount, -875);
console.log('PASS: dashboard dates, metric selection and payment filter keep current debt independent');

// Verify both the real AbortSignal transport and the hook cleanup, without a browser.
const { driverService } = load('src/service/drivers.service.ts', { './api/axiosClient': axiosModule });
let locationSignal;
let abortedLocation = false;
let markLocationStarted;
const locationStarted = new Promise((resolve) => { markLocationStarted = resolve; });
axiosClient.defaults.adapter = (config) => {
  locationSignal = config.signal;
  markLocationStarted();
  return new Promise((resolve, reject) => {
    config.signal.addEventListener('abort', () => {
      abortedLocation = true;
      reject(new axios.CanceledError());
    }, { once: true });
  });
};
let driverQuery;
let closeMap;
const { useDriverLocations } = load('src/hooks/drivers/use.drivers.ts', {
  react: { useEffect: (effect) => { closeMap = effect(); } },
  '@tanstack/react-query': { useQueryClient: () => queryClient, useQuery: (options) => { driverQuery = options; return {}; } },
  '../../service/drivers.service': { driverService },
  '../../store/app.store': { useAppStore },
  '../../store/auth.store': { useAuthStore },
  '../../store/toast.store': {},
  '../use.error.handler': {},
  '../../data/models/user/utils/user.utils': {},
  '../../config/query.keys': { queryKeys },
});
useDriverLocations('restaurant', true);
assert.equal(driverQuery.enabled, true);
assert.equal(driverQuery.refetchInterval, 60000);
const pendingLocations = queryClient.fetchQuery(driverQuery);
const cancelledLocations = assert.rejects(pendingLocations);
await locationStarted;
assert.equal(locationSignal.aborted, false);
closeMap();
await cancelledLocations;
assert.equal(locationSignal.aborted, true);
assert.equal(abortedLocation, true);
useDriverLocations('restaurant', false);
assert.equal(driverQuery.enabled, false);
assert.equal(driverQuery.refetchInterval, false);
console.log('PASS: closing the driver map stops polling and aborts the active HTTP request');

const { paymentService } = load('src/service/payment.service.ts', { './api/axiosClient': axiosModule });
let confirmationRequest;
axiosClient.defaults.adapter = async (config) => {
  confirmationRequest = config;
  return { data: { data: { verified: true, pending: false, restaurantId: 'restaurant', amountPaid: 100 } }, status: 200, statusText: 'OK', headers: {}, config };
};
await paymentService.confirmDebtSession('restaurant', 'cs_test_123', signal);
assert.equal(confirmationRequest.method, 'post');
assert.equal(confirmationRequest.url, '/payments/restaurant/restaurant/platform-debt-session/cs_test_123/confirm');
assert.equal(confirmationRequest.signal, signal);
assert.equal(confirmationRequest.data, undefined); // Never accept a browser-supplied paid amount.
let confirmationQuery;
const invalidatedKeys = [];
let confirmedPayment;
const { useDebtPayment } = load('src/hooks/payments/use.debt.payment.ts', {
  react: { useEffect: (effect) => effect() },
  '@tanstack/react-query': {
    useQueryClient: () => ({ invalidateQueries: ({ queryKey }) => { invalidatedKeys.push(queryKey); } }),
    useQuery: (options) => { confirmationQuery = options; return { data: confirmedPayment }; },
  },
  '../../service/payment.service': { paymentService },
  '../../config/query.keys': { queryKeys },
});
useDebtPayment(null, null, true);
assert.equal(confirmationQuery.enabled, false);
assert.equal(invalidatedKeys.length, 0);
useDebtPayment('restaurant', 'cs_test_123', true);
assert.equal(confirmationQuery.enabled, true);
assert.equal(confirmationQuery.refetchInterval({ state: { data: { pending: true }, dataUpdateCount: 1 } }), 3000);
assert.equal(confirmationQuery.refetchInterval({ state: { data: { pending: true }, dataUpdateCount: 10 } }), false);
assert.equal(confirmationQuery.refetchInterval({ state: { data: { pending: false, verified: true }, dataUpdateCount: 1 } }), false);
confirmedPayment = { verified: true };
useDebtPayment('restaurant', 'cs_test_123', true);
assert.equal(invalidatedKeys[0][0], 'statistics');
assert.equal(invalidatedKeys[1][0], 'restaurants');
console.log('PASS: return-page verification uses the server, bounds polling and refreshes debt only after recording payment');

const { createPendingOrderAlerts } = load('src/utils/pending.order.alerts.ts', { '../service/order.service': orderModule });
const pendingAlerts = createPendingOrderAlerts('restaurant', 'user');
const pendingAlertOrder = { id: 'recovered-order', restaurantId: 'restaurant', status: OrderStatus.PENDING };
assert.equal(pendingAlerts.claim(pendingAlertOrder), true); // HTTP recovery first.
assert.equal(pendingAlerts.claim(pendingAlertOrder), false); // Socket duplicate.
assert.equal(pendingAlerts.claim(pendingAlertOrder), false); // Poll after dismissal.
assert.equal(pendingAlerts.claim({ ...pendingAlertOrder, id: 'foreign', restaurantId: 'other' }), false);
assert.equal(pendingAlerts.claim({ ...pendingAlertOrder, id: 'accepted', status: OrderStatus.CONFIRMED }), false);
pendingAlerts.rememberResolved({ ...pendingAlertOrder, id: 'resolved', status: OrderStatus.CANCELLED });
assert.equal(pendingAlerts.claim({ ...pendingAlertOrder, id: 'resolved' }), false);
pendingAlerts.reset(); // StrictMode teardown must not swallow recovered alerts on replay.
assert.equal(pendingAlerts.claim(pendingAlertOrder), true);

const recoveryEffects = [];
let refIndex = 0;
let recoveryQuery;
let socketOrderEvent;
let soundsPlayed = 0;
const customNotifications = [];
const audio = { play: () => { soundsPlayed++; return Promise.resolve(); }, pause: () => {}, currentTime: 0 };
const hookReact = {
  ...require('react'),
  useCallback: (callback) => callback,
  useMemo: (factory) => factory(),
  useRef: (initial) => ({ current: refIndex++ === 0 ? audio : initial }),
  useEffect: (effect) => recoveryEffects.push(effect),
};
const { default: RecoveryManager } = load('src/components/managers/SocketManager.tsx', {
  react: hookReact,
  '@tanstack/react-query': { useQueryClient: () => queryClient, useQuery: (options) => { recoveryQuery = options; return { data: [pendingAlertOrder] }; } },
  '../../store/socket.store': { useSocketStore: () => ({ connect: (_id, callback) => { socketOrderEvent = callback; }, disconnect: () => {} }) },
  '../../store/app.store': { useAppStore: () => ({ activeRestaurant: { id: 'restaurant' } }) },
  '../../store/auth.store': { useAuthStore: () => ({ isAuthenticated: true, user: { id: 'user', role: { name: 'restaurant_admin' } } }) },
  '../../store/toast.store': { useToastStore: (select) => select({ addToast: () => {}, removeToast: () => {}, addCustomToast: (content) => { customNotifications.push(content); } }) },
  '../common/OrderNotificationToast': { default: () => null, __esModule: true },
  '../../service/order.service': orderModule,
  '../../utils/order.cache.utils': { syncOrderInCache },
  '../../utils/order.actions': actions,
  '../../hooks/use.error.handler': { useErrorHandler: () => ({ handleError: () => {} }) },
  'react-i18next': { useTranslation: () => ({ t: (key) => key }) },
  '../../config/roles': { ROLES: { ADMIN: 'restaurant_admin', SUPER_ADMIN: 'super_admin' } },
  '../../config/query.keys': { queryKeys },
  '../../utils/pending.order.alerts': { createPendingOrderAlerts },
}, { window: { removeEventListener: () => {}, addEventListener: () => {} } });
RecoveryManager();
const recoveryCleanups = recoveryEffects.map((effect) => effect());
assert.equal(recoveryQuery.enabled, true);
assert.equal(recoveryQuery.refetchInterval, 30000);
assert.equal(recoveryQuery.refetchIntervalInBackground, true);
assert.equal(customNotifications.length, 1);
assert.equal(soundsPlayed, 1);
socketOrderEvent(pendingAlertOrder, 'newOrder');
assert.equal(customNotifications.length, 1);
customNotifications[0].props.onClose();
socketOrderEvent(pendingAlertOrder, 'newOrder');
assert.equal(soundsPlayed, 1);
recoveryCleanups.forEach((cleanup) => cleanup?.());
console.log('PASS: global polling recovers audible order alerts and deduplicates socket/poll/dismissal events');

// Modal placement is independent of the list's loading/empty branch. No browser/UI test.
const driversPage = readFileSync('src/pages/drivers/DriversPage.tsx', 'utf8');
assert.ok(driversPage.indexOf('</BasePageLayout>') < driversPage.indexOf('<DriversMapModal'));
assert.ok(driversPage.indexOf('</BasePageLayout>') < driversPage.indexOf('<DriverDetailModal'));
console.log('PASS: driver dialogs are outside the layout branch that hides empty search results');
queryClient.clear();

const importUtils = load('src/utils/product.import.utils.ts');
const importSections = [{ id: 'section-a', name: 'Sushi', status: 'active' }];
const importRow = {
  sourceRow: 2, sourceCategory: 'Sushi', name: 'Roll', description: '', price: 0,
  menuSectionId: 'section-a', prepTimeMin: null, prepTimeMax: null,
  status: 'pending', productId: null, version: 3, duplicateProductId: null,
};
assert.equal(importUtils.importRowIssues(importRow, importSections).length, 0);
assert.ok(importUtils.importRowIssues({ ...importRow, price: null }, importSections).includes('price_error'));
assert.ok(importUtils.importRowIssues({ ...importRow, price: -1 }, importSections).includes('price_error'));
assert.ok(importUtils.importRowIssues({ ...importRow, price: 10.001 }, importSections).includes('price_error'));
assert.ok(importUtils.importRowIssues({ ...importRow, menuSectionId: 'foreign' }, importSections).includes('section_error'));
assert.ok(importUtils.importRowIssues({ ...importRow, prepTimeMin: 20, prepTimeMax: 10 }, importSections).includes('prep_error'));
const importEdit = importUtils.toImportEdit(importRow, { price: null, prepTimeMin: 0, allowDuplicate: true, productId: 'injected' });
assert.equal(importEdit.price, null);
assert.equal(importEdit.prepTimeMin, 0);
assert.equal(importEdit.expectedVersion, 3);
assert.equal(importUtils.toImportEdit({ ...importRow, version: 8 }, { expectedVersion: 3, name: 'Local edit' }).expectedVersion, 3);
assert.equal(importEdit.allowDuplicate, true);
assert.ok(!('productId' in importEdit));
assert.equal(importUtils.hasImportDuplicate(importRow, [importRow, { ...importRow, sourceRow: 3, name: '  Róll ' }]), true);
assert.equal(importUtils.hasImportDuplicate(importRow, [importRow, { ...importRow, sourceRow: 3, name: 'Roll', status: 'skipped' }]), false);
assert.deepEqual([...importUtils.importDuplicateRows([importRow, { ...importRow, sourceRow: 3, name: '  Róll ' }])], [2, 3]);
assert.equal(importUtils.applyImportDraft({ ...importRow, duplicateProductId: 'old-match' }, { name: 'Different roll' }).duplicateProductId, null);
console.log('PASS: Excel import draft validation preserves blanks/zero, checks duplicates, and allowlists idempotent row commits');

const importService = load('src/service/product.import.service.ts', { './api/axiosClient': axiosModule }).productImportService;
axiosClient.defaults.adapter = async (config) => {
  requests.push(config);
  return { data: { data: {} }, status: 200, statusText: 'OK', headers: {}, config };
};
const menuFile = new File(['xlsx-bytes'], 'Menu.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
await importService.upload('restaurant-a', menuFile);
const menuUpload = requests.at(-1);
assert.ok(menuUpload.data instanceof FormData);
assert.equal(await menuUpload.data.get('file').text(), 'xlsx-bytes');
await importService.commit('import-a', importEdit);
assert.equal(requests.at(-1).url, '/product-imports/import-a/rows/2/commit');
assert.equal(JSON.parse(requests.at(-1).data).expectedVersion, 3);
console.log('PASS: Excel file bytes use multipart upload and row saves carry their stable import/row/version');
const importApp = readFileSync('src/App.tsx', 'utf8');
assert.ok(importApp.includes('path="products/import"'));
assert.ok(readFileSync('src/pages/products/ProductsPage.tsx', 'utf8').includes('Routes.ProductImport'));
assert.ok(importApp.includes('path="products/add"'));
console.log('PASS: Excel import has its own route and leaves the ordinary product creation route intact');

const promoService = load('src/service/promotion.service.ts', { './api/axiosClient': axiosModule });
const promoUtils = load('src/utils/promotion.utils.ts', { '../service/promotion.service': promoService });
const promoSections = [{ id: 'sushi', name: 'Sushi', status: 'active' }, { id: 'specials', name: 'Especiales', status: 'active' }, { id: 'paused', status: 'inactive' }];
const promoProducts = [
  { id: 'roll', status: 'active', menuSections: [promoSections[0], promoSections[1]] },
  { id: 'new', status: 'active', menuSections: [promoSections[0]] },
  { id: 'inactive', status: 'inactive', menuSections: [promoSections[0]] },
];
const sectionTargets = promoUtils.promotionTargets('sections', ['roll'], ['sushi', 'specials', 'sushi']);
assert.equal(sectionTargets.scope, 'sections');
assert.deepEqual([...sectionTargets.sectionIds], ['sushi', 'specials']);
assert.ok(!('productIds' in sectionTargets));
const productTargets = promoUtils.promotionTargets('products', ['roll'], ['sushi']);
assert.deepEqual([...productTargets.productIds], ['roll']);
assert.ok(!('sectionIds' in productTargets));
assert.deepEqual([...promoUtils.includedPromotionProducts(promoProducts, promoSections, 'sections', [], ['sushi', 'specials']).map(p => p.id)], ['roll', 'new']);
assert.deepEqual([...promoUtils.includedPromotionProducts(promoProducts, promoSections, 'products', ['roll'], ['sushi']).map(p => p.id)], ['roll']);
const promoForm = { name: 'Promo', description: '', type: 'percentage', value: '20', startDate: '2026-10-24T12:00', endDate: '2026-10-31T23:59', scope: 'sections', sectionIds: ['sushi'], productIds: [] };
assert.equal(Object.keys(promoUtils.validatePromotionForm(promoForm, promoProducts, promoSections)).length, 0);
for (const value of ['', '-1', '101', 'NaN', '10.123']) assert.ok(promoUtils.validatePromotionForm({ ...promoForm, value }, promoProducts, promoSections).value);
assert.ok(!promoUtils.validatePromotionForm({ ...promoForm, type: 'bogo', value: '' }, promoProducts, promoSections).value);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, sectionIds: [] }, promoProducts, promoSections).targets);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, sectionIds: ['foreign'] }, promoProducts, promoSections).targets);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, sectionIds: ['paused'] }, promoProducts, promoSections).targets);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, endDate: promoForm.startDate }, promoProducts, promoSections).endDate);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, startDate: 'invalid' }, promoProducts, promoSections).startDate);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, name: '   ' }, promoProducts, promoSections).name);
assert.ok(promoUtils.validatePromotionForm({ ...promoForm, description: 'x'.repeat(256) }, promoProducts, promoSections).description);
const originalIso = '2026-10-24T18:00:00.000Z';
assert.equal(new Date(promoUtils.promotionDateInput(originalIso)).toISOString(), originalIso);
await promoService.promotionsService.create({ restaurantId: 'restaurant', ...sectionTargets });
assert.equal(requests.at(-1).url, '/promotions');
assert.equal(JSON.parse(requests.at(-1).data).scope, 'sections');
assert.ok(!('productIds' in JSON.parse(requests.at(-1).data)));
await promoService.promotionsService.update('promo', productTargets);
assert.equal(requests.at(-1).url, '/promotions/promo');
assert.deepEqual(JSON.parse(requests.at(-1).data), { scope: 'products', productIds: ['roll'] });
console.log('PASS: promotions keep product/section payloads exclusive, deduplicate previews, validate selections/discounts and round-trip local dates');

// The kitchen needs total quantities across all parent-product units.
assert.equal(actions.orderModifierSummary({ id: 'extra', name: 'Cheese', groupName: 'Extras', price: 12, quantity: 3, totalPrice: 36 }, 2).quantity, 6);
assert.equal(actions.orderModifierSummary({ id: 'extra', name: 'Cheese', groupName: 'Extras', price: 12, quantity: 3, totalPrice: 36 }, 2).total, 72);
assert.equal(actions.orderModifierSummary({ id: 'legacy-extra', name: 'Cheese', groupName: 'Extras', price: 12 }, 2).quantity, 2);
assert.equal(actions.orderModifierSummary({ id: 'legacy-extra', name: 'Cheese', groupName: 'Extras', price: 12 }, 2).total, 24);
console.log('PASS: modifier totals preserve per-product quantities and legacy defaults');

const commissionRestaurantModule = load('src/service/restaurant.service.ts', { './api/axiosClient': axiosModule });
const commissionUtils = load('src/utils/commission.utils.ts', { '../service/restaurant.service': commissionRestaurantModule });
for (const raw of ['', ' ', '-1', '101', 'Infinity', 'NaN', '0.001']) assert.ok(commissionUtils.commissionValidation('percentage', raw));
for (const raw of ['0', '100', '12.5']) assert.equal(commissionUtils.commissionValidation('percentage', raw), undefined);
assert.equal(commissionUtils.commissionValidation('fixed_amount', '150.50'), undefined);
assert.equal(commissionUtils.commissionValidation('fixed_amount', '99999999.99'), undefined);
assert.ok(commissionUtils.commissionValidation('fixed_amount', '100000000'));
assert.ok(commissionUtils.commissionValidation('invalid', '20'));
assert.throws(() => commissionUtils.commissionPayload('percentage', '150'));
assert.equal(commissionUtils.commissionAmount('percentage', 20, 200), 40);
assert.equal(commissionUtils.commissionAmount('fixed_amount', 15.5, 200), 15.5);
assert.equal(commissionUtils.formatCommission('percentage', '12.50', 'es-MX'), '12.5%');
assert.ok(commissionUtils.formatCommission('fixed_amount', '12.50', 'es-MX').includes('12.50'));
assert.equal(commissionUtils.formatCommission(undefined, undefined, 'es-MX'), '—');
axiosClient.defaults.adapter = async config => {
  requests.push(config);
  return { data: { data: { id: 'restaurant', commissionType: 'fixed_amount', commissionValue: '15.50' } }, status: 200, statusText: 'OK', headers: {}, config };
};
await commissionRestaurantModule.restaurantService.updateCommission('restaurant', { ...commissionUtils.commissionPayload('fixed_amount', '15.50'), currentBalance: 0, stripeFeePct: 0 });
assert.equal(requests.at(-1).method, 'patch');
assert.equal(requests.at(-1).url, '/restaurants/restaurant/admin-config');
assert.deepEqual(JSON.parse(requests.at(-1).data), { commissionType: 'fixed_amount', commissionValue: 15.5 });

const commissionMutations = [];
const commissionInvalidations = [];
const commissionHook = load('src/hooks/restaurants/use.operations.ts', {
  '@tanstack/react-query': {
    useQuery: () => ({}),
    useQueryClient: () => ({ setQueryData: (key, data) => queryClient.setQueryData(key, data), invalidateQueries: ({ queryKey }) => { commissionInvalidations.push(queryKey); return Promise.resolve(); } }),
    useMutation: options => { commissionMutations.push(options); return { mutateAsync: options.mutationFn, isPending: false }; },
  },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  '../../service/restaurant.service': commissionRestaurantModule,
  '../../store/toast.store': { useToastStore: selector => selector({ addToast: () => {} }) },
  '../use.error.handler': { useErrorHandler: () => ({ handleError: () => {} }) },
  '../../config/query.keys': { queryKeys },
  '../../store/app.store': { useAppStore },
});
commissionHook.useRestaurantOperations();
useAppStore.getState().setActiveRestaurant({ id: 'restaurant', name: 'Current', currentBalance: -100 });
const savedCommission = { id: 'restaurant', commissionType: 'fixed_amount', commissionValue: '15.50' };
commissionMutations[0].onSuccess(savedCommission, { id: 'restaurant' });
assert.equal(queryClient.getQueryData(queryKeys.restaurants.detail('restaurant')).commissionValue, '15.50');
assert.equal(useAppStore.getState().activeRestaurant.commissionValue, '15.50');
assert.equal(useAppStore.getState().activeRestaurant.currentBalance, -100);
assert.ok(commissionInvalidations.some(key => JSON.stringify(key) === JSON.stringify(queryKeys.restaurants.all)));
useAppStore.getState().setActiveRestaurant({ id: 'other-restaurant', commissionValue: '5' });
commissionMutations[0].onSuccess(savedCommission, { id: 'restaurant' });
assert.equal(useAppStore.getState().activeRestaurant.commissionValue, '5');
console.log('PASS: restaurant commissions validate percentage/fixed limits, send only scoped fields and refresh caches without altering debt or another restaurant');

const supportModule = load('src/service/support.service.ts', { './api/axiosClient': axiosModule });
const supportId = '10000000-0000-4000-8000-000000000001';
const supportDetail = { id: supportId, status: 'resolved', managementVersion: 1, history: [{ comment: 'Reviewed' }] };
const supportRequests = [];
axiosClient.defaults.adapter = async config => {
  supportRequests.push(config);
  return { data: { data: config.url.endsWith('/status') ? supportDetail : config.url.endsWith(supportId) ? supportDetail : { items: [], page: 2, total: 0 } }, status: 200, statusText: 'OK', headers: {}, config };
};
const supportFilters = { source: 'courier_mobile', status: 'pending', search: 'SUP', page: 2, limit: 20 };
await supportModule.supportService.list(supportFilters, signal);
assert.equal(supportRequests[0].url, '/admin/support-requests');
assert.equal(supportRequests[0].signal, signal);
assert.deepEqual({ ...supportRequests[0].params }, supportFilters);
assert.equal(await supportModule.supportService.detail(supportId, signal), supportDetail);
assert.equal(supportRequests[1].signal, signal);
await supportModule.supportService.update(supportId, { status: 'resolved', comment: ' Reviewed ', expectedVersion: 0, actorUserId: 'forged', restaurantId: 'foreign' });
assert.equal(supportRequests[2].url, `/admin/support-requests/${supportId}/status`);
assert.deepEqual(JSON.parse(supportRequests[2].data), { status: 'resolved', comment: 'Reviewed', expectedVersion: 0 });

const supportRoles = load('src/config/roles.ts', { './routes': load('src/config/routes.ts') });
for (const role of Object.values(supportRoles.ROLES)) {
  for (const restaurant of [false, true]) {
    assert.equal(supportRoles.getMenuForRole(role, restaurant).some(item => item.path === '/admin/help-feedback'), role === 'super_admin' && !restaurant);
  }
}
let supportRole = 'super_admin';
let supportRestaurant = null;
const supportQueryOptions = [];
let supportMutationOptions;
const supportInvalidations = [];
const { useSupport } = load('src/hooks/support/use.support.ts', {
  '@tanstack/react-query': {
    useQuery: options => { supportQueryOptions.push(options); return {}; },
    useQueryClient: () => ({ setQueryData: (key, data) => queryClient.setQueryData(key, data), invalidateQueries: ({ queryKey }) => { supportInvalidations.push(queryKey); return Promise.resolve(); } }),
    useMutation: options => { supportMutationOptions = options; return { mutateAsync: options.mutationFn, isPending: false }; },
  },
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  '../../service/support.service': supportModule,
  '../../config/query.keys': { queryKeys },
  '../../config/roles': supportRoles,
  '../../data/models/api/api.types': apiTypes,
  '../../store/auth.store': { useAuthStore: selector => selector({ user: { role: { name: supportRole } } }) },
  '../../store/app.store': { useAppStore: selector => selector({ activeRestaurant: supportRestaurant }) },
  '../../store/toast.store': { useToastStore: selector => selector({ addToast: () => {} }) },
  '../use.error.handler': { useErrorHandler: () => ({ handleError: () => {} }) },
});
for (const role of ['super_admin', 'restaurant_admin', 'restaurant_manager', 'driver', 'customer', undefined]) {
  supportRole = role;
  for (const restaurant of [null, { id: 'restaurant' }]) {
    supportRestaurant = restaurant;
    for (const detailId of [undefined, supportId]) {
      supportQueryOptions.length = 0;
      const hook = useSupport(supportFilters, detailId);
      const allowed = role === 'super_admin' && !restaurant;
      assert.equal(supportQueryOptions[0].enabled, allowed && !detailId);
      assert.equal(supportQueryOptions[1].enabled, allowed && Boolean(detailId));
      if (!allowed || !detailId) await assert.rejects(async () => hook.update.mutateAsync({ status: 'resolved', comment: 'Reviewed', expectedVersion: 0 }));
    }
  }
}
supportRole = 'super_admin';
supportRestaurant = null;
useSupport(supportFilters, supportId);
supportMutationOptions.onSuccess(supportDetail);
assert.equal(queryClient.getQueryData(queryKeys.support.detail(supportId)), supportDetail);
assert.ok(supportInvalidations.some(key => JSON.stringify(key) === JSON.stringify(queryKeys.support.lists)));
supportMutationOptions.onError(new apiTypes.AppError('Stale version', 409));
assert.ok(supportInvalidations.some(key => JSON.stringify(key) === JSON.stringify(queryKeys.support.detail(supportId))));
const systemScope = readFileSync('src/routes/SystemScopeGuard.tsx', 'utf8');
assert.match(systemScope, /restaurant\s*\?\s*<Navigate/);
const supportRoutes = readFileSync('src/App.tsx', 'utf8');
assert.match(supportRoutes, /<Route element={<SystemScopeGuard\s*\/>}>[\s\S]*?path="help-feedback"[\s\S]*?path="help-feedback\/:id"[\s\S]*?<\/Route>/);
console.log('PASS: system support preserves pagination/abort/version contracts, allowlists updates, gates menu/queries by system role and context, and refreshes detail on conflicts');

const themeSource = readFileSync('src/index.css', 'utf8');
const lightTheme = themeSource.split(':root.dark')[0];
const darkTheme = themeSource.split(':root.dark')[1];
const colorToken = (source, name) => source.match(new RegExp(`--color-${name}:\\s*(#[a-f0-9]{6})`, 'i'))?.[1].toLowerCase();
const luminance = hex => {
  const channels = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
assert.equal(colorToken(lightTheme, 'primary'), '#0f3d2e');
assert.equal(colorToken(lightTheme, 'brand-lime'), '#7cb342');
assert.equal(colorToken(lightTheme, 'background'), '#f4f5f0');
for (const theme of [lightTheme, darkTheme]) {
  assert.ok(contrast(colorToken(theme, 'primary'), colorToken(theme, 'primary-contrast')) >= 4.5);
  assert.ok(contrast(colorToken(theme, 'primary'), colorToken(theme, 'background-card')) >= 4.5);
  assert.ok(contrast(colorToken(theme, 'text-muted'), colorToken(theme, 'background')) >= 4.5);
}
for (const asset of ['itake-logo-vector.svg', 'itake-logo-dark-vector.svg', 'itake-icon-vector.svg']) {
  const svg = readFileSync(`public/branding/${asset}`, 'utf8');
  assert.match(svg, /<svg/);
  assert.match(svg, /Itake/);
  assert.match(svg, / C /);
  assert.match(svg, /<rect[^>]+rx="215"/);
  assert.doesNotMatch(svg, /<script|<image|https?:\/\/(?!www\.w3\.org)/i);
}
const brandConfig = readFileSync('src/config/brand.ts', 'utf8');
assert.doesNotMatch(brandConfig, /\.png/);
assert.match(brandConfig, /itake-logo-dark-vector\.svg/);
assert.match(readFileSync('index.html', 'utf8'), /<title>Itake<\/title>/);
assert.match(readFileSync('index.html', 'utf8'), /href="\/branding\/itake-icon-vector.svg"/);
for (const language of ['en', 'es']) {
  const catalog = JSON.parse(readFileSync(`src/locales/${language}/translation.json`, 'utf8'));
  assert.match(catalog.login.login_description, /{{appName}}/);
  assert.doesNotMatch(catalog.login.login_description, /Baiyu|Morelos Flavours/);
}
console.log('PASS: Itake bundles official vector assets, removes old login branding, and preserves accessible primary/text contrast in light and dark themes');

// Exercise onboarding handlers through their rendered fields, without a database.
function onboardingForm(file, { actor, activeRestaurant = null, uploadUrl = 'https://example.test/upload.png', params = {} } = {}) {
  const state = [];
  let cursor = 0;
  let tree;
  const created = [];
  const updated = [];
  const userEdits = [];
  const ordinaryUserEdits = [];
  const uploaded = [];
  const toasts = [];
  let navigated = false;
  const react = {
    useState: initial => {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useEffect: () => {}, useRef: value => ({ current: value }), lazy: () => 'MapPicker', Suspense: 'Suspense',
  };
  const imagePaths = load('src/hooks/images/use.images.upload.ts', {
    react, '../use.error.handler': {}, '../../service/images.service': {},
  }).FILES_PATHS;
  const deps = {
    react: { ...react, default: react, __esModule: true },
    'react-router-dom': { useParams: () => params },
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '../../hooks/navigation/use.app.navigation': { useAppNavigation: () => ({ goBack: () => { navigated = true; } }) },
    '../../hooks/users/use.users': { useUsers: () => ({ users: [], createUser: async data => created.push(data), updateUserAsSuperAdmin: async data => userEdits.push(data), updateUser: async data => ordinaryUserEdits.push(data) }) },
    '../../hooks/restaurants/use.restaurant': { useRestaurants: () => ({ restaurants: [], createRestaurant: async data => created.push(data), updateRestaurant: async data => updated.push(data) }) },
    '../../hooks/images/use.images.upload': { FILES_PATHS: imagePaths, useImagesUpload: () => ({ uploadFile: async (file, path) => { uploaded.push({ file, path }); return uploadUrl; } }) },
    '../../store/toast.store': { useToastStore: selector => selector({ addToast: (...args) => toasts.push(args) }) },
    '../../store/auth.store': { useAuthStore: selector => selector({ user: actor }) },
    '../../store/app.store': { useAppStore: selector => selector({ activeRestaurant }) },
    '../../data/models/user/utils/user.utils': { isSuperAdmin: user => user?.role.name === 'super_admin' },
    '../../utils/validation.utils': load('src/utils/validation.utils.ts'),
    '../../utils/format.phone.utils': load('src/utils/format.phone.utils.ts'),
    '../../data/models/restaurant/restaurant': load('src/data/models/restaurant/restaurant.ts'),
    '../../config/preparation-time.config': load('src/config/preparation-time.config.ts'),
    '../../config/roles': { ROLES: { ADMIN: 'restaurant_admin', MANAGER: 'restaurant_manager', SUPER_ADMIN: 'super_admin' } },
    '../../components/common/ImageUploadInput': { ImageUploadInput: 'ImageUploadInput' },
  };
  for (const component of ['AnatomyButton', 'AnatomyRolesSelect', 'AnatomySelect', 'AnatomyTextField', 'AnatomyTextFieldPassword']) {
    deps[`../../components/anatomy/${component}`] = { default: component, __esModule: true };
  }
  deps['../../components/anatomy/AnatomyText'] = { default: { H3: 'h3', Label: 'label', Small: 'small' }, __esModule: true };
  deps['../../components/layout/BaseLayout'] = { default: 'BasePageLayout', __esModule: true };
  const Component = load(file, deps).default;
  const render = () => { cursor = 0; tree = Component(); return tree; };
  function nodes(value) {
    if (!value || typeof value !== 'object') return [];
    if (Array.isArray(value)) return value.flatMap(nodes);
    return [value, ...nodes(value.props?.children), ...nodes(value.props?.headerActions)];
  }
  const field = label => nodes(tree).find(node => node.props?.label === label);
  const change = (label, value) => { field(label).props.onChange({ target: { value } }); render(); };
  render();
  return { render, nodes: () => nodes(tree), field, change, created, updated, userEdits, ordinaryUserEdits, uploaded, toasts, get navigated() { return navigated; }, save: () => nodes(tree.props.headerActions).find(node => node.type === 'AnatomyButton').props.onClick() };
}
const superActor = { role: { name: 'super_admin' } };
function fillUser(form) {
  for (const [label, value] of Object.entries({ 'users.first_name': 'Juan', 'users.last_name': 'Perez', 'forms.username': 'juan.perez', 'users.phone_number': '5512345678', 'users.assigne_role': '2' })) form.change(label, value);
  form.nodes().find(node => node.type === 'AnatomyTextFieldPassword')?.props.onChange({ target: { value: 'StrongPass1!' } });
  form.render();
}
const userFormPath = 'src/pages/users/UserFormPage.tsx';
const withoutRestaurant = onboardingForm(userFormPath, { actor: superActor, activeRestaurant: { id: 'stale-selection' } });
fillUser(withoutRestaurant);
assert.equal(withoutRestaurant.field('users.assigne_restaurant').props.value, '');
withoutRestaurant.nodes().find(node => node.type === 'ImageUploadInput').props.onFileSelect(new File(['png'], 'avatar.png', { type: 'image/png' }));
withoutRestaurant.render();
await withoutRestaurant.save();
assert.equal(withoutRestaurant.created.length, 1);
assert.equal(withoutRestaurant.created[0].restaurantId, undefined);
assert.equal(withoutRestaurant.uploaded[0].path, 'general/users');
assert.equal(withoutRestaurant.created[0].profileImageUrl, 'https://example.test/upload.png');
assert.equal(withoutRestaurant.navigated, true);
const withRestaurant = onboardingForm(userFormPath, { actor: superActor });
fillUser(withRestaurant);
withRestaurant.change('users.first_name', 'Juan José');
withRestaurant.change('users.assigne_restaurant', 'chosen-restaurant');
await withRestaurant.save();
assert.equal(withRestaurant.created[0].restaurantId, 'chosen-restaurant');
assert.equal(new URL(withRestaurant.created[0].profileImageUrl).searchParams.get('name'), 'Juan José Perez');
assert.doesNotMatch(withRestaurant.created[0].profileImageUrl, /\s/);
const restaurantActor = onboardingForm(userFormPath, { actor: { role: { name: 'restaurant_admin' }, restaurantId: 'session-restaurant' }, activeRestaurant: { id: 'stale-selection' } });
fillUser(restaurantActor);
assert.equal(restaurantActor.field('users.assigne_restaurant'), undefined);
await restaurantActor.save();
assert.equal(restaurantActor.created[0].restaurantId, 'session-restaurant');
const failedUpload = onboardingForm(userFormPath, { actor: superActor, uploadUrl: null });
fillUser(failedUpload);
failedUpload.nodes().find(node => node.type === 'ImageUploadInput').props.onFileSelect(new File(['png'], 'avatar.png', { type: 'image/png' }));
failedUpload.render();
await failedUpload.save();
assert.equal(failedUpload.created.length, 0);
assert.equal(failedUpload.navigated, false);
const restaurantForm = onboardingForm('src/pages/restaurants/RestaurantFormPage.tsx', { actor: superActor });
const priceSelect = restaurantForm.field('restaurants.price_range');
assert.equal(priceSelect.props.value, '');
assert.equal(priceSelect.props.children[0].props.value, '');
assert.equal(priceSelect.props.children[0].props.disabled, true);
await restaurantForm.save();
restaurantForm.render();
assert.equal(restaurantForm.field('restaurants.price_range').props.error, 'restaurants.select_price_range');
assert.equal(restaurantForm.created.length, 0);
function fillRestaurant(form) {
  for (const [label, value] of Object.entries({ 'restaurants.field_name': 'New restaurant', 'restaurants.field_owner': 'owner-id', 'common.description': 'Description', 'restaurants.email': 'restaurant@example.test', 'restaurants.rfc': 'XAXX010101000' })) form.change(label, value);
  form.nodes().find(node => node.props?.onLocationSelect).props.onLocationSelect({ streetAddress: 'Main street', colony: 'Centro', city: 'Mexico City', state: 'CDMX', zipCode: '06000', lat: 19.43, lng: -99.13 });
  for (const label of ['images.upload_logo', 'images.upload_cover']) form.field(label).props.onFileSelect(new File(['png'], 'restaurant.png', { type: 'image/png' }));
  form.render();
}
fillRestaurant(restaurantForm);
for (const price of ['$', '$$', '$$$', '$$$$']) {
  restaurantForm.change('restaurants.price_range', price);
  assert.equal(restaurantForm.field('restaurants.price_range').props.value, price);
  await restaurantForm.save();
  restaurantForm.render();
  assert.equal(restaurantForm.created.at(-1).priceRange, price);
}
const reservedRestaurantId = restaurantForm.created[0].id;
assert.match(reservedRestaurantId, /^[a-f0-9-]{36}$/);
assert.equal(restaurantForm.uploaded[0].path, `general/restaurants/${reservedRestaurantId}/images/logo`);
assert.equal(restaurantForm.uploaded[1].path, `general/restaurants/${reservedRestaurantId}/images/banners`);
const editingRestaurant = onboardingForm('src/pages/restaurants/RestaurantFormPage.tsx', { actor: superActor, params: { id: reservedRestaurantId } });
fillRestaurant(editingRestaurant);
editingRestaurant.change('restaurants.price_range', '$$');
await editingRestaurant.save();
assert.equal(editingRestaurant.uploaded[0].path, `general/restaurants/${reservedRestaurantId}/images/logo`);
assert.equal(editingRestaurant.uploaded[1].path, `general/restaurants/${reservedRestaurantId}/images/banners`);
assert.equal(editingRestaurant.updated[0].id, reservedRestaurantId);
assert.equal(editingRestaurant.updated[0].data.id, undefined);
const restaurantUploadFailure = onboardingForm('src/pages/restaurants/RestaurantFormPage.tsx', { actor: superActor, uploadUrl: null });
fillRestaurant(restaurantUploadFailure);
restaurantUploadFailure.change('restaurants.price_range', '$');
await restaurantUploadFailure.save();
assert.equal(restaurantUploadFailure.created.length, 0);
assert.equal(restaurantUploadFailure.navigated, false);
restaurantUploadFailure.render();
await restaurantUploadFailure.save();
assert.equal(restaurantUploadFailure.uploaded[0].path, restaurantUploadFailure.uploaded[1].path);
const imageFolders = load('src/hooks/images/use.images.upload.ts', { react: {}, '../use.error.handler': {}, '../../service/images.service': {} }).FILES_PATHS;
for (const [name, suffix] of Object.entries({ RestaurantsLogo: 'logo', RestaurantsBanner: 'banners', Products: 'products', RestaurantUsers: 'users', Drivers: 'drivers', RestaurantCoupons: 'coupons' })) {
  assert.equal(imageFolders[name](reservedRestaurantId), `general/restaurants/${reservedRestaurantId}/images/${suffix}`);
}
assert.equal(imageFolders.RestaurantUsers(), 'general/users');
assert.equal(imageFolders.RestaurantCoupons(), 'general/coupons');
assert.throws(() => imageFolders.RestaurantsLogo(''));
assert.throws(() => imageFolders.Products('../other'));
console.log('PASS: every restaurant upload shares its restaurant ID root; new restaurant images and creation use the same reserved UUID, edits keep the stored ID, and retries keep the same folder');
console.log('PASS: super admins create users with optional restaurant/images, restaurant admins retain session scope, failed uploads abort saving, and prices require an explicit selection matching the API');

const manualPayments = load('src/service/manual-payments.service.ts', { './api/axiosClient': axiosModule }).manualPaymentsService;
const depositRequests = [];
const savedDeposit = { id: 'request-id', restaurantId: 'restaurant', status: 'paid', amount: 100 };
axiosClient.defaults.adapter = async config => {
  depositRequests.push(config);
  return { data: { data: config.url.endsWith('/paid') ? { request: savedDeposit, balance: 0 } : savedDeposit }, status: 200, statusText: 'OK', headers: {}, config };
};
await manualPayments.list('restaurant/foreign', signal);
assert.equal(depositRequests.at(-1).url, '/payments/restaurant/restaurant%2Fforeign/manual');
assert.equal(depositRequests.at(-1).signal, signal);
await manualPayments.create('restaurant', { requestId: 'uuid', accountNumber: ' 012345678901234567 ', accountHolder: ' Itake MX ', amount: 100, recipientEmail: ' owner@example.test ', status: 'paid', paidBy: 'forged', currentBalance: 0 });
assert.deepEqual(JSON.parse(depositRequests.at(-1).data), { requestId: 'uuid', accountNumber: '012345678901234567', accountHolder: 'Itake MX', amount: 100, recipientEmail: 'owner@example.test' });
assert.deepEqual(await manualPayments.markPaid('restaurant', 'request-id'), { request: savedDeposit, balance: 0 });
assert.equal(depositRequests.at(-1).method, 'patch');
assert.equal(depositRequests.at(-1).url, '/payments/restaurant/restaurant/manual/request-id/paid');
assert.equal(depositRequests.at(-1).data, undefined);
await manualPayments.send('restaurant', 'request-id');
assert.equal(depositRequests.at(-1).url, '/payments/restaurant/restaurant/manual/request-id/email');
await manualPayments.contact('restaurant');
assert.equal(depositRequests.at(-1).url, '/payments/restaurant/restaurant/administrator-contact');
await commissionRestaurantModule.restaurantService.updateStripeConfig('restaurant', { stripeOnboardingCompleted: true, stripeChargesEnabled: true, stripePayoutsEnabled: false, stripeAccountId: null, currentBalance: 0, status: 'active' });
assert.equal(depositRequests.at(-1).url, '/restaurants/restaurant/stripe-config');
assert.deepEqual(JSON.parse(depositRequests.at(-1).data), { stripeOnboardingCompleted: true, stripeChargesEnabled: true, stripePayoutsEnabled: false, stripeAccountId: null });

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
let cardActor;
const cardModule = load('src/pages/restaurants/components/RestaurantCard.tsx', {
  'react-i18next': { useTranslation: () => ({ t: key => key }) },
  '../../../components/anatomy/AnatomyText': { default: { Label: 'span', Small: 'small', H3: 'h3', Body: 'span' }, __esModule: true },
  '../../../components/anatomy/AnatomyCardActions': { default: () => null, __esModule: true },
  '../../../components/anatomy/AnatomyTag': { default: ({ children }) => React.createElement('span', null, children), __esModule: true },
  '../../../components/anatomy/AnatomyButton': { default: ({ children }) => React.createElement('button', null, children), __esModule: true },
  '../../../store/auth.store': { useAuthStore: () => ({ user: cardActor }) },
  '../../../data/models/user/utils/user.utils': load('src/data/models/user/utils/user.utils.ts'),
  '../../../config/status.config': load('src/config/status.config.ts'),
  './ManageRestaurantSettingsModal': { default: () => null, __esModule: true },
  './RestaurantStripeConfig': { default: () => null, __esModule: true },
  './RestaurantPayments': { default: () => null, __esModule: true },
});
for (const roleId of [1, 2, 3, 4, 5]) {
  cardActor = { id: 'actor', role: { id: roleId } };
  const html = renderToStaticMarkup(React.createElement(cardModule.RestaurantCard, { restaurant: { id: 'restaurant', name: 'Restaurant', status: 'active', priceRange: '$$$', isOpen: true }, onEnterDashboard: () => {}, onEdit: () => {}, onViewDetail: () => {} }));
  assert.equal(html.includes('restaurant_billing.stripe_config'), roleId === 1);
  assert.equal(html.includes('restaurant_billing.payments'), roleId === 1);
}
const statisticsSource = readFileSync('src/pages/statistics/StatisticsPage.tsx', 'utf8');
assert.doesNotMatch(statisticsSource, /generate_payment_link|handlePaymentLink|paymentLink\.url/);
assert.match(statisticsSource, /<ContactAdministratorButton/);
console.log('PASS: manual deposit requests allowlist payloads, confirmation cannot forge amounts/balances, Stripe flags use their dedicated route, admin buttons are role-scoped, and the debt card offers administrator contact');

const superEditor = onboardingForm(userFormPath, { actor: superActor, params: { id: 'target-user' } });
fillUser(superEditor);
superEditor.change('users.last_name', '');
superEditor.change('forms.username', '');
superEditor.change('users.assigne_role', '1');
assert.equal(superEditor.field('users.user_id').props.value, 'target-user');
assert.equal(superEditor.field('users.user_id').props.readOnly, true);
assert.equal(superEditor.field('users.user_id').props.disabled, true);
assert.equal(superEditor.field('users.assigne_role').props.allowedRoles, undefined);
await superEditor.save();
assert.equal(superEditor.userEdits.length, 1);
assert.equal(superEditor.userEdits[0].id, 'target-user');
assert.equal(superEditor.userEdits[0].data.password, 'StrongPass1!');
assert.equal(superEditor.userEdits[0].data.username, null);
assert.equal(superEditor.userEdits[0].data.lastName, null);
assert.equal(superEditor.userEdits[0].data.restaurantId, null);
assert.equal(superEditor.userEdits[0].data.id, undefined);
const limitedEditor = onboardingForm(userFormPath, { actor: { id: 'restaurant-admin', role: { name: 'restaurant_admin' }, restaurantId: 'session-restaurant' }, params: { id: 'manager-user' } });
fillUser(limitedEditor);
assert.equal(limitedEditor.nodes().some(node => node.type === 'AnatomyTextFieldPassword'), false);
assert.equal(limitedEditor.field('users.user_id'), undefined);
await limitedEditor.save();
assert.equal(limitedEditor.userEdits.length, 0);
assert.equal(limitedEditor.ordinaryUserEdits[0].data.password, undefined);
const adminUserModule = load('src/service/user.service.ts', { './api/axiosClient': axiosModule });
await adminUserModule.userService.updateAsSuperAdmin('target/user', { firstName: 'Updated', password: 'NewPassword1!', username: null, id: 'forged-id', currentRefreshToken: 'forged-token' });
assert.equal(depositRequests.at(-1).url, '/users/target%2Fuser/admin');
assert.deepEqual(JSON.parse(depositRequests.at(-1).data), { firstName: 'Updated', password: 'NewPassword1!', username: null });

let usersActor = { id: 'super', role: { id: 1, name: 'super_admin' } };
const userMutations = [];
const userQueries = [];
const userInvalidations = [];
const logoutUser = [];
const updatedSessionUsers = [];
const mockAuth = selector => selector({ user: usersActor });
mockAuth.getState = () => ({ user: usersActor, logout: () => logoutUser.push(true) });
mockAuth.setState = state => updatedSessionUsers.push(state.user);
const usersHookModule = load('src/hooks/users/use.users.ts', {
  '@tanstack/react-query': {
    useQuery: options => { userQueries.push(options); return {}; },
    useQueryClient: () => ({ getQueryData: () => undefined, invalidateQueries: ({ queryKey }) => { userInvalidations.push(queryKey); return Promise.resolve(); } }),
    useMutation: options => { userMutations.push(options); return { mutateAsync: options.mutationFn, isPending: false }; },
  },
  '../use.error.handler': { useErrorHandler: () => ({ handleError: () => {} }) },
  '../../store/toast.store': { useToastStore: selector => selector({ addToast: () => {} }) },
  '../../service/user.service': adminUserModule,
  '../../store/auth.store': { useAuthStore: mockAuth },
  '../../store/app.store': { useAppStore: selector => selector({ activeRestaurant: { id: 'stale-selection' } }) },
  '../../config/query.keys': { queryKeys },
  '../../data/models/user/utils/user.utils': load('src/data/models/user/utils/user.utils.ts'),
});
usersHookModule.useUsers();
assert.deepEqual([...userQueries.at(-1).queryKey], ['users', 'all']);
await userQueries.at(-1).queryFn();
assert.equal(depositRequests.at(-1).url, '/users');
userMutations.at(-1).onSuccess({ id: 'super', role: { id: 1, name: 'super_admin' }, status: 'active', phone: usersActor.phone }, { data: {} });
assert.equal(updatedSessionUsers.length, 1);
userMutations.at(-1).onSuccess({ id: 'super', role: { id: 1, name: 'super_admin' }, status: 'active', phone: usersActor.phone }, { data: { password: 'NewPassword1!' } });
assert.equal(logoutUser.length, 1);
assert.ok(userInvalidations.some(key => JSON.stringify(key) === JSON.stringify(queryKeys.drivers.all)));
usersActor = { id: 'restaurant-admin', role: { id: 2, name: 'restaurant_admin' } };
const limitedUsersHook = usersHookModule.useUsers();
assert.throws(() => limitedUsersHook.updateUserAsSuperAdmin({ id: 'target', data: { roleId: 1 } }), /Only super administrators/);
console.log('PASS: super admin editing covers every account role with immutable IDs, nullable contact fields and password resets; ordinary team editing cannot reset passwords and global listings ignore stale restaurant selection');

assert.equal(withoutRestaurant.field('users.assigne_role').props.allowedRoles, undefined);
assert.deepEqual(Array.from(restaurantActor.field('users.assigne_role').props.allowedRoles), ['restaurant_admin', 'restaurant_manager']);
const deletionRequests = [];
let deletionStatus = 200;
const deletionModule = load('src/service/account-deletion.service.ts', {}, {
  fetch: async (url, options) => {
    deletionRequests.push({ url, options });
    return { ok: deletionStatus === 200, status: deletionStatus, json: async () => ({ data: { token: 'proof', expiresIn: 300, phone: '***1111', success: true } }) };
  },
});
await deletionModule.accountDeletionService.requestCode('+525511111111', signal);
await deletionModule.accountDeletionService.verify('+525511111111', 'Secret1!', '1234', signal);
await deletionModule.accountDeletionService.confirm('proof', signal);
for (const { url, options } of deletionRequests) {
  assert.equal(options.credentials, 'omit');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.signal, signal);
  assert.equal(options.headers.Authorization, undefined);
  assert.doesNotMatch(url, /5511111111|Secret|proof/);
}
assert.deepEqual(JSON.parse(deletionRequests[0].options.body), { phone: '+525511111111', profile: 'customer' });
assert.deepEqual(JSON.parse(deletionRequests[1].options.body), { phone: '+525511111111', password: 'Secret1!', code: '1234' });
assert.deepEqual(JSON.parse(deletionRequests[2].options.body), { token: 'proof', confirmation: true });
deletionStatus = 401;
await assert.rejects(deletionModule.accountDeletionService.confirm('invalid'), error => error.status === 401);

function deletionWizard() {
  const state = [];
  let cursor = 0;
  let tree;
  const calls = [];
  const react = {
    useState: initial => {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useEffect: () => {}, useRef: value => ({ current: value }),
  };
  const service = {
    requestCode: async () => { calls.push('code'); },
    verify: async () => { calls.push('verify'); return { token: 'verified-proof', expiresIn: 300, phone: '***1111' }; },
    confirm: async token => { calls.push(token); return { success: true }; },
  };
  const deps = {
    react,
    'react-i18next': { useTranslation: () => ({ t: key => key }) },
    '../../config/brand': { APP_NAME: 'Itake', BRAND_ASSETS: { logo: '/logo.svg' } },
    '../../service/account-deletion.service': { ...deletionModule, accountDeletionService: service },
    '../../components/common/ConfirmModal': { default: 'ConfirmModal', __esModule: true },
  };
  for (const name of ['AnatomyButton', 'AnatomyTextField', 'AnatomyTextFieldPassword']) deps[`../../components/anatomy/${name}`] = { default: name, __esModule: true };
  const Component = load('src/pages/account/DeleteAccountPage.tsx', deps, { AbortController, DOMException }).default;
  function nodes(value) {
    if (!value || typeof value !== 'object') return [];
    if (Array.isArray(value)) return value.flatMap(nodes);
    return [value, ...nodes(value.props?.children)];
  }
  const render = () => { cursor = 0; tree = Component(); };
  const find = predicate => nodes(tree).find(predicate);
  const change = (label, value) => { find(node => node.props?.label === label).props.onChange({ target: { value } }); render(); };
  const submit = async () => { find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); await new Promise(resolve => setImmediate(resolve)); render(); };
  render();
  return { render, find, change, submit, calls };
}
const wizard = deletionWizard();
assert.equal(wizard.calls.length, 0);
await wizard.submit();
assert.equal(wizard.calls.length, 0);
wizard.change('delete_account.phone', '5511111111');
wizard.change('forms.password', 'Secret1!');
await wizard.submit();
assert.deepEqual(wizard.calls, ['code']);
wizard.change('delete_account.code', '12');
await wizard.submit();
assert.deepEqual(wizard.calls, ['code']);
wizard.change('delete_account.code', '1234');
await wizard.submit();
assert.deepEqual(wizard.calls, ['code', 'verify']);
let modal = wizard.find(node => node.type === 'ConfirmModal');
modal.props.onConfirm();
await new Promise(resolve => setImmediate(resolve));
assert.equal(wizard.calls.length, 2);
let removeButton = wizard.find(node => node.type === 'AnatomyButton' && node.props?.variant === 'danger');
assert.equal(removeButton.props.disabled, true);
wizard.find(node => node.type === 'input' && node.props.type === 'checkbox').props.onChange({ target: { checked: true } });
wizard.render();
removeButton = wizard.find(node => node.type === 'AnatomyButton' && node.props?.variant === 'danger');
removeButton.props.onClick();
wizard.render();
modal = wizard.find(node => node.type === 'ConfirmModal');
assert.equal(modal.props.isOpen, true);
assert.equal(wizard.calls.length, 2);
modal.props.onConfirm();
await new Promise(resolve => setImmediate(resolve));
wizard.render();
assert.deepEqual(wizard.calls, ['code', 'verify', 'verified-proof']);
assert.ok(wizard.find(node => node.props?.role === 'status'));
console.log('PASS: super admin creation allows every role; public deletion isolates session credentials and requires valid identity, OTP, acknowledgement and a final modal before deletion');

const healthNavigation = load('src/components/layout/sidebar-navigation.ts', {
  '../../config/roles': supportRoles,
});
const navigationPaths = navigation => [
  ...navigation.direct.map(link => link.path),
  ...navigation.groups.flatMap(group => group.entries.flatMap(entry => entry.kind === 'link' ? [entry.link.path] : [])),
];
for (const role of ['super_admin', 'restaurant_admin', 'restaurant_manager']) {
  for (const scoped of [false, true]) {
    const navigation = healthNavigation.getSidebarNavigation(role, scoped);
    const expected = supportRoles.getMenuForRole(role, scoped).map(link => link.path).sort();
    assert.equal(JSON.stringify(navigationPaths(navigation).sort()), JSON.stringify(expected));
    assert.equal(new Set(navigationPaths(navigation)).size, expected.length);
    assert.equal(navigationPaths(navigation).some(path => path.startsWith('/admin/system-health')), role === 'super_admin' && !scoped);
  }
}
const systemHealthNavigation = healthNavigation.getSidebarNavigation('super_admin', false);
assert.equal(JSON.stringify(systemHealthNavigation.groups.map(group => group.id)), JSON.stringify(['platform', 'health', 'assistance']));
assert.equal(systemHealthNavigation.groups.find(group => group.id === 'health').entries.length, 6);
assert.equal(healthNavigation.getActiveSidebarPath(systemHealthNavigation, '/admin/system-health/otp/case-id'), '/admin/system-health/otp');
assert.equal(healthNavigation.getActiveSidebarPath(systemHealthNavigation, '/admin/system-health/email-templates'), '/admin/system-health/email-templates');
const templateRequests = [];
axiosClient.defaults.adapter = async config => {
  templateRequests.push(config);
  return { data: { data: { status: 'accepted' } }, status: 200, statusText: 'OK', headers: {}, config };
};
const templateService = load('src/service/email-templates.service.ts', { './api/axiosClient': axiosModule }).emailTemplatesService;
await templateService.catalog(signal);
assert.equal(templateRequests[0].url, '/admin/system-health/email-templates');
assert.equal(templateRequests[0].signal, signal);
await templateService.send({ email: ' qa@example.test ', template: 'reset_password', fields: { code: '0037' }, to: 'forged@example.test', html: '<script>bad</script>' });
assert.deepEqual(JSON.parse(templateRequests[1].data), { email: 'qa@example.test', template: 'reset_password', fields: { code: '0037' } });
const systemHealthRoutes = readFileSync('src/App.tsx', 'utf8');
for (const suffix of ['otp', 'push', 'payments', 'email-templates', 'crashlytics', 'crashlytics/issues/:issueId']) {
  assert.match(systemHealthRoutes, new RegExp(`<Route element={<SystemScopeGuard\\s*\\/>}>[\\s\\S]*?path="system-health/${suffix}"[\\s\\S]*?<\\/Route>`));
}
console.log('PASS: system navigation groups every granted destination once, isolates health pages to super admin scope, selects nested OTP routes correctly, and template delivery allowlists its payload and preserves leading-zero codes');

// Money and transport contracts; no browser or UI interaction.
const parsePaymentAmount = load('src/utils/payment-amount.ts').parsePaymentAmount;
for (const [input, expected] of [['3500',3500],['3500.50',3500.5],['3500,50',3500.5],['0.01',0.01],['99999999.99',99999999.99]]) assert.equal(parsePaymentAmount(input),expected);
for (const input of ['', '0', '-5', '3,500', '3,500.50', '3.500,50', '1e3', '1.001', '100000000']) assert.equal(parsePaymentAmount(input),null);
axiosClient.defaults.adapter=async config=>{depositRequests.push(config);return {data:{data:savedDeposit},status:200,statusText:'OK',headers:{},config};};
await manualPayments.cancel('restaurant','request/foreign','  Incorrect account  ');
assert.equal(depositRequests.at(-1).url,'/payments/restaurant/restaurant/manual/request%2Fforeign/cancel');
assert.deepEqual(JSON.parse(depositRequests.at(-1).data),{reason:'Incorrect account'});
const crashRequests=[];
axiosClient.defaults.adapter=async config=>{crashRequests.push(config);return {data:{data:{items:[],status:'created'}},status:200,statusText:'OK',headers:{},config};};
const crashService=load('src/service/crashlytics.service.ts',{'./api/axiosClient':axiosModule}).crashlyticsService;
const crashScope={profile:'driver',platform:'ios',projectId:'foreign',appId:'foreign'};
await crashService.issues({...crashScope,since:'2026-12-01T00:00:00Z',until:'2026-12-10T00:00:00Z',type:'FATAL',pageToken:'cursor'},signal);
assert.equal(crashRequests.at(-1).url,'/admin/system-health/crashlytics/issues');
assert.equal(crashRequests.at(-1).signal,signal);
assert.equal(crashRequests.at(-1).params.projectId,undefined);
assert.equal(crashRequests.at(-1).params.appId,undefined);
assert.equal(crashRequests.at(-1).params.pageToken,'cursor');
await crashService.state('issue/foreign',crashScope,'CLOSED');
assert.equal(crashRequests.at(-1).url,'/admin/system-health/crashlytics/issues/issue%2Fforeign/state');
assert.deepEqual(JSON.parse(crashRequests.at(-1).data),{state:'CLOSED'});
assert.deepEqual(crashRequests.at(-1).params,{profile:'driver',platform:'ios'});
await crashService.addNote('issue',crashScope,'  Investigating  ');
assert.deepEqual(JSON.parse(crashRequests.at(-1).data),{body:'Investigating'});
await crashService.notes('issue',crashScope,signal,'next');
assert.equal(crashRequests.at(-1).params.pageToken,'next');
assert.equal(healthNavigation.getActiveSidebarPath(systemHealthNavigation,'/admin/system-health/crashlytics/issues/issue'),'/admin/system-health/crashlytics');
console.log('PASS: payment amounts parse plain pesos without ambiguous thousands separators, cancellation sends only a reason, and Crashlytics scopes, cursors and mutations remain allowlisted');
