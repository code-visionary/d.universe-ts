import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import YAML from 'yaml';
import { DUniverse } from '../src/client.js';
import type { ExternalRefEntityType } from '../src/resources/external-refs.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SPEC_PATH = path.join(ROOT_DIR, 'spec/dapp-api-universe.yml');

interface OpenApiSpec {
  readonly paths: Record<
    string,
    Record<
      string,
      {
        readonly operationId?: string;
        readonly responses?: Record<string, unknown>;
      }
    >
  >;
}

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);

/**
 * Sentinel path tokens injected into every SDK method call so the recording fetch
 * can normalize observed wire paths back to exact OpenAPI path templates.
 */
const SENTINEL_TO_PARAM: ReadonlyArray<readonly [string, string]> = [
  ['__SENTINEL_LINE_ITEM_ID__', '{line_item_id}'],
  ['__SENTINEL_ASSIGNEE_ID__', '{assigneeId}'],
  ['__SENTINEL_ENTITY_TYPE__', '{entityType}'],
  ['__SENTINEL_EXTERNAL_ID__', '{externalId}'],
  ['__SENTINEL_ENTITY_ID__', '{entityId}'],
  ['__SENTINEL_UNIT_ID__', '{unitId}'],
  ['__SENTINEL_USER_ID__', '{userId}'],
  ['__SENTINEL_ORG_ID__', '{orgId}'],
  ['__SENTINEL_HUB_ID__', '{hubId}'],
  ['__SENTINEL_ID__', '{id}'],
];

function normalizeWirePath(pathname: string): string {
  let normalized = pathname;
  for (const [sentinel, param] of SENTINEL_TO_PARAM) {
    normalized = normalized.replaceAll(sentinel, param);
  }
  return normalized;
}

describe('100% OpenAPI operation coverage gate', () => {
  it('maps and executes every single (method, path) operation in spec/dapp-api-universe.yml', async () => {
    const spec = YAML.parse(readFileSync(SPEC_PATH, 'utf8')) as OpenApiSpec;

    const specOperations = new Map<string, string>();
    for (const [specPath, pathItem] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(pathItem)) {
        if (!HTTP_METHODS.has(method)) continue;
        const key = `${method.toUpperCase()} ${specPath}`;
        specOperations.set(key, operation.operationId ?? key);
      }
    }

    expect(specOperations.size).toBeGreaterThan(0);

    const observed = new Map<string, number>();

    const recordingFetch: typeof globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = (init?.method ?? 'GET').toUpperCase();
      const normalizedPath = normalizeWirePath(url.pathname);
      const opKey = `${method} ${normalizedPath}`;
      observed.set(opKey, (observed.get(opKey) ?? 0) + 1);

      if (normalizedPath === '/oauth/token') {
        return new Response(
          JSON.stringify({
            access_token: 'tok_coverage',
            token_type: 'Bearer',
            expires_in: 900,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (normalizedPath === '/.well-known/jwks.json') {
        return new Response(JSON.stringify({ keys: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (normalizedPath.endsWith('.csv')) {
        return new Response('id,amount\n', {
          status: 200,
          headers: { 'content-type': 'text/csv' },
        });
      }
      return new Response(
        JSON.stringify({
          code: 200,
          message: 'OK',
          data: [],
          metadata: { total: 0, limit: 20, offset: 0, has_more: false },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };

    const client = new DUniverse({
      tokenProvider: {
        getAccessToken: async () => 'tok_coverage',
        invalidate: () => undefined,
      },
      baseUrl: 'https://coverage.local',
      fetch: recordingFetch,
    });

    const ID = '__SENTINEL_ID__';
    const HUB_ID = '__SENTINEL_HUB_ID__';
    const ORG_ID = '__SENTINEL_ORG_ID__';
    const UNIT_ID = '__SENTINEL_UNIT_ID__';
    const USER_ID = '__SENTINEL_USER_ID__';
    const ASSIGNEE_ID = '__SENTINEL_ASSIGNEE_ID__';
    const LINE_ITEM_ID = '__SENTINEL_LINE_ITEM_ID__';
    const ENTITY_TYPE = '__SENTINEL_ENTITY_TYPE__';
    const ENTITY_ID = '__SENTINEL_ENTITY_ID__';
    const EXTERNAL_ID = '__SENTINEL_EXTERNAL_ID__';

    // Cast helper only for empty synthetic payload fixtures in coverage dispatch
    const body = <T>(): T => ({}) as T;

    const invocations: Array<Promise<unknown>> = [
      // OAuth 2.0 (2)
      client.oauth.getJwks(),
      client.oauth.issueToken({ grant_type: 'client_credentials' }),

      // Orders (6)
      client.orders
        .list()
        .page(),
      client.orders.get(ID),
      client.orders.acknowledge(ID),
      client.orders.updatePicking(ID, LINE_ITEM_ID, body()),
      client.orders.updateStatus(ID, body()),
      client.orders.salesRepCommissionsSummary({ from: '2026-12-01', to: '2026-12-11' }),

      // Stock (6)
      client.stock
        .listLowStock(ID)
        .page(),
      client.stock.listUnitStock(ID),
      client.stock.listMovements(ID).page(),
      client.stock.adjust(ID, body()),
      client.stock.receive(ID, body()),
      client.stock.reconcile(ID, { on_hand: 10, idempotency_key: 'cov-1' }),

      // External Refs (4)
      client.externalRefs
        .list()
        .page(),
      client.externalRefs.upsertBatch(body()),
      client.externalRefs.lookup(body()),
      client.externalRefs.delete(ENTITY_TYPE as ExternalRefEntityType, EXTERNAL_ID),

      // Catalog: Categories (2)
      client.catalog.categories
        .list()
        .page(),
      client.catalog.categories.get(ID),

      // Catalog: Content Categories (3)
      client.catalog.contentCategories
        .list()
        .page(),
      client.catalog.contentCategories.get(ID),
      client.catalog.contentCategories.getProperties(ID),

      // Catalog: Properties (6)
      client.catalog.properties
        .list()
        .page(),
      client.catalog.properties.resolve(body()),
      client.catalog.properties.get(ID),
      client.catalog.properties.getMainColor(ID, { hex: '#FF0000' }),
      client.catalog.properties.listValues(ID).page(),
      client.catalog.properties.resolveValue(ID, body()),

      // Catalog: Templates (2)
      client.catalog.templates
        .list()
        .page(),
      client.catalog.templates.get(ID),

      // Catalog: Org Units (14)
      client.catalog.orgUnits
        .list(ORG_ID)
        .page(),
      client.catalog.orgUnits.create(ORG_ID, body()),
      client.catalog.orgUnits.promote(ORG_ID, body()),
      client.catalog.orgUnits.delete(ORG_ID, ID),
      client.catalog.orgUnits.get(ORG_ID, ID),
      client.catalog.orgUnits.update(ORG_ID, ID, body()),
      client.catalog.orgUnits.listHubs(ORG_ID, ID),
      client.catalog.orgUnits.publishToHubs(ORG_ID, ID, body()),
      client.catalog.orgUnits.setHubs(ORG_ID, ID, body()),
      client.catalog.orgUnits.unpublishFromHub(ORG_ID, ID, HUB_ID),
      client.catalog.orgUnits.publishUnitsToHub(ORG_ID, HUB_ID, body()),
      client.catalog.orgUnits.linkHubUnit(ORG_ID, ID, body()),
      client.catalog.orgUnits.previewLinkHubUnit(ORG_ID, ID, body()),
      client.catalog.orgUnits.replaceVariants(ORG_ID, ID, body()),

      // Catalog: Units (9)
      client.catalog.units
        .list()
        .page(),
      client.catalog.units.create(body()),
      client.catalog.units.delete(ID),
      client.catalog.units.get(ID),
      client.catalog.units.update(ID, body()),
      client.catalog.units.updateHubOffer(ID, body()),
      client.catalog.units.updateSlug(ID, body()),
      client.catalog.units.getSlugAvailability(ID),
      client.catalog.units.replaceVariants(ID, body()),

      // Catalog: Unit Fulfillment Settings (4)
      client.catalog.unitFulfillmentSettings.get(UNIT_ID),
      client.catalog.unitFulfillmentSettings.update(UNIT_ID, body()),
      client.catalog.unitFulfillmentSettings.delete(UNIT_ID),
      client.catalog.unitFulfillmentSettings.listCapacityConflicts(UNIT_ID),

      // Catalog: Variants (6)
      client.catalog.variants
        .list()
        .page(),
      client.catalog.variants.create(body()),
      client.catalog.variants.delete(ID),
      client.catalog.variants.get(ID),
      client.catalog.variants.update(ID, body()),
      client.catalog.variants.setDefault(ID),

      // Catalog: Prices (4)
      client.catalog.prices
        .list()
        .page(),
      client.catalog.prices.create(body()),
      client.catalog.prices.get(ID),
      client.catalog.prices.update(ID, body()),

      // Catalog: Media (10)
      client.catalog.media
        .list()
        .page(),
      client.catalog.media.listForEntity(ENTITY_TYPE, ENTITY_ID).page(),
      client.catalog.media.bulkDeleteForEntity(ENTITY_TYPE, ENTITY_ID),
      client.catalog.media.upload(ENTITY_TYPE, ENTITY_ID, body()),
      client.catalog.media.uploadBatch(ENTITY_TYPE, ENTITY_ID, body()),
      client.catalog.media.reorder(ENTITY_TYPE, ENTITY_ID, []),
      client.catalog.media.createUpload(ENTITY_TYPE, ENTITY_ID, body()),
      client.catalog.media.createUploadsBatch(ENTITY_TYPE, ENTITY_ID, body()),
      client.catalog.media.delete(ID),
      client.catalog.media.update(ID, body()),

      // Fulfillments (13)
      client.fulfillments
        .list()
        .page(),
      client.fulfillments.getCurrentByAssignee(ASSIGNEE_ID),
      client.fulfillments.counts(),
      client.fulfillments.get(ID),
      client.fulfillments.advance(ID, body()),
      client.fulfillments.moveBooking(ID, body()),
      client.fulfillments.assign(ID, body()),
      client.fulfillments.setEstimatedDelivery(ID, body()),
      client.fulfillments.rescheduleDelivery(ID, body()),
      client.fulfillments
        .findRescheduleSlots(ID, { start_date: '2026-12-11', end_date: '2026-12-12' })
        .page(),
      client.fulfillments.rescheduleBooking(ID, body()),
      client.fulfillments.findBookingStartTimes(ID, { date: '2026-12-11' }),
      client.fulfillments.updateStatus(ID, body()),

      // Agendas (6)
      client.agendas.get(ID),
      client.agendas.update(ID, body()),
      client.agendas.replaceAvailability(ID, body()),
      client.agendas.getHubAgenda(HUB_ID, { date: '2026-12-11' }),
      client.agendas.listHubAgendas(HUB_ID).page(),
      client.agendas.attendantCommissionsSummary({ from: '2026-12-01', to: '2026-12-11' }),

      // Hubs (3)
      client.hubs
        .list()
        .page(),
      client.hubs.get(ID),
      client.hubs.getDashboard(ID, { from: '2026-12-01', to: '2026-12-11' }),

      // Settings (17)
      client.settings
        .listExceptions()
        .page(),
      client.settings.getException(ID),
      client.settings.updateException(ID, body()),
      client.settings.listMethods().page(),
      client.settings.getMethod(ID),
      client.settings.updateMethod(ID, body()),
      client.settings.listWindows().page(),
      client.settings.getWindow(ID),
      client.settings.updateWindow(ID, body()),
      client.settings.get(HUB_ID),
      client.settings.update(HUB_ID, body()),
      client.settings.replaceAvailability(HUB_ID, body()),
      client.settings.replaceMethods(HUB_ID, body()),
      client.settings.deleteWorkArea(HUB_ID),
      client.settings.getWorkArea(HUB_ID),
      client.settings.saveWorkArea(HUB_ID, body()),
      client.settings.listWorkAreaCities(HUB_ID),

      // Clients (3)
      client.clients
        .list(ID)
        .page(),
      client.clients.get(ID, USER_ID),
      client.clients.listCustomers(ID).page(),

      // Finance (3)
      client.finance.get(ID),
      client.finance.listStatement(ID).page(),
      client.finance.exportStatementCsv(ID),
    ];

    await Promise.all(invocations);

    const missing = [...specOperations.entries()]
      .filter(([key]) => !observed.has(key))
      .map(([key, opId]) => `${key} [${opId}]`);

    const extra = [...observed.keys()].filter((key) => !specOperations.has(key));

    expect(missing).toEqual([]);
    expect(extra).toEqual([]);
    expect(observed.size).toBe(specOperations.size);
    expect(invocations).toHaveLength(specOperations.size);
  });
});
