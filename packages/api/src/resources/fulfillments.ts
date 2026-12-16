import type { PageIterable, RequestOptions } from '@code-visionary/d-universe-core';
import type { OpData, OpJsonBody, OpListItem, OpQuery } from '../types.js';
import { BaseResource } from './base.js';

/** Delivery and service booking fulfillment endpoints (13 operations). */
export class FulfillmentsResource extends BaseResource {
  /** List fulfillments with filtering, sorting, and lazy auto-pagination (`ListAdminFulfillments`). */
  list(
    query?: OpQuery<'ListAdminFulfillments'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'ListAdminFulfillments'>> {
    return this.paginate('/api/v1/fulfillments', query, options);
  }

  /** Get the currently active fulfillment assigned to an attendant or delivery personnel (`GetCurrentAdminFulfillmentByAssignee`). */
  getCurrentByAssignee(
    assigneeId: string,
    options?: RequestOptions,
  ): Promise<OpData<'GetCurrentAdminFulfillmentByAssignee'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/fulfillments/assignees/${this.encode(assigneeId)}/current`,
    });
  }

  /** Count fulfillments grouped by status (`CountAdminFulfillmentsByStatus`). */
  counts(
    query?: OpQuery<'CountAdminFulfillmentsByStatus'>,
    options?: RequestOptions,
  ): Promise<OpData<'CountAdminFulfillmentsByStatus'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: '/api/v1/fulfillments/counts',
      query: this.query(query),
    });
  }

  /** Retrieve a single fulfillment by UUID (`GetAdminFulfillment`). */
  get(
    id: string,
    query?: OpQuery<'GetAdminFulfillment'>,
    options?: RequestOptions,
  ): Promise<OpData<'GetAdminFulfillment'>> {
    return this.requestData({
      ...options,
      method: 'GET',
      path: `/api/v1/fulfillments/${this.encode(id)}`,
      query: this.query(query, ['include']),
    });
  }

  /** Advance a fulfillment to its next lifecycle state (`AdvanceAdminFulfillment`). */
  advance(
    id: string,
    body: OpJsonBody<'AdvanceAdminFulfillment'>,
    options?: RequestOptions,
  ): Promise<OpData<'AdvanceAdminFulfillment'>> {
    return this.requestData({
      ...options,
      method: 'POST',
      path: `/api/v1/fulfillments/${this.encode(id)}/advance`,
      body,
    });
  }

  /** Move a service booking to a different agenda (`MoveAdminBooking`). */
  moveBooking(
    id: string,
    body: OpJsonBody<'MoveAdminBooking'>,
    options?: RequestOptions,
  ): Promise<OpData<'MoveAdminBooking'>> {
    return this.requestData({
      ...options,
      method: 'PATCH',
      path: `/api/v1/fulfillments/${this.encode(id)}/agenda`,
      body,
    });
  }

  /** Assign or unassign an attendant or delivery personnel on a fulfillment (`AssignAdminFulfillment`). */
  assign(
    id: string,
    body: OpJsonBody<'AssignAdminFulfillment'>,
    options?: RequestOptions,
  ): Promise<OpData<'AssignAdminFulfillment'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/fulfillments/${this.encode(id)}/assignee`,
      body,
    });
  }

  /** Set or update the estimated arrival timestamp on an express delivery (`SetAdminFulfillmentEstimatedDelivery`). */
  setEstimatedDelivery(
    id: string,
    body: OpJsonBody<'SetAdminFulfillmentEstimatedDelivery'>,
    options?: RequestOptions,
  ): Promise<OpData<'SetAdminFulfillmentEstimatedDelivery'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/fulfillments/${this.encode(id)}/estimated-delivery`,
      body,
    });
  }

  /** Reschedule a delivery to another delivery slot (`RescheduleAdminDelivery`). */
  rescheduleDelivery(
    id: string,
    body: OpJsonBody<'RescheduleAdminDelivery'>,
    options?: RequestOptions,
  ): Promise<OpData<'RescheduleAdminDelivery'>> {
    return this.requestData({
      ...options,
      method: 'PATCH',
      path: `/api/v1/fulfillments/${this.encode(id)}/slot`,
      body,
    });
  }

  /** Find available reschedule delivery slots for a fulfillment (`FindAdminRescheduleSlots`). */
  findRescheduleSlots(
    id: string,
    query: OpQuery<'FindAdminRescheduleSlots'>,
    options?: RequestOptions,
  ): PageIterable<OpListItem<'FindAdminRescheduleSlots'>> {
    return this.paginate(`/api/v1/fulfillments/${this.encode(id)}/slots`, query, options);
  }

  /** Reschedule a booking to a new start time (`RescheduleAdminBooking`). */
  rescheduleBooking(
    id: string,
    body: OpJsonBody<'RescheduleAdminBooking'>,
    options?: RequestOptions,
  ): Promise<OpData<'RescheduleAdminBooking'>> {
    return this.requestData({
      ...options,
      method: 'PATCH',
      path: `/api/v1/fulfillments/${this.encode(id)}/start-time`,
      body,
    });
  }

  /** Find available booking start times for a fulfillment (`FindAdminBookingStartTimes`). */
  findBookingStartTimes(
    id: string,
    query: OpQuery<'FindAdminBookingStartTimes'>,
    options?: RequestOptions,
  ): Promise<OpListItem<'FindAdminBookingStartTimes'>[]> {
    return this.requestList({
      ...options,
      method: 'GET',
      path: `/api/v1/fulfillments/${this.encode(id)}/start-times`,
      query: this.query(query),
    });
  }

  /** Set a fulfillment's status explicitly (`UpdateAdminFulfillmentStatus`). */
  updateStatus(
    id: string,
    body: OpJsonBody<'UpdateAdminFulfillmentStatus'>,
    options?: RequestOptions,
  ): Promise<OpData<'UpdateAdminFulfillmentStatus'>> {
    return this.requestData({
      ...options,
      method: 'PUT',
      path: `/api/v1/fulfillments/${this.encode(id)}/status`,
      body,
    });
  }
}
