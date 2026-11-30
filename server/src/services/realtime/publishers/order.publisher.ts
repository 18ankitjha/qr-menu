import { ROOMS, RESTAURANT_EVENTS } from '../constants/realtime.constants';
import { IOrderSignal } from '../interfaces/realtime.interface';
import { publish } from './publish';
import { tableChanged } from './table.publisher';

// ============================================================
// Order publisher — staff screens + the diners at that table.
// (The kitchen board room is paused; add ROOMS.kitchen(restaurantId) back to the publish list to re-enable it.)
// ============================================================

interface IOrderLike {
  _id: { toString(): string };
  restaurantId: { toString(): string };
  tableId: { toString(): string };
  tableNumber: number;
  status: string;
}

const signalOf = (order: IOrderLike): IOrderSignal => ({
  orderId: order._id.toString(),
  tableId: order.tableId.toString(),
  tableNumber: order.tableNumber,
  status: order.status,
});

const toStaff = (order: IOrderLike, event: string, by?: string) => {
  const restaurantId = order.restaurantId.toString();
  publish([ROOMS.restaurant(restaurantId) /* , ROOMS.kitchen(restaurantId) — paused */], event, signalOf(order));
  tableChanged(restaurantId, order.tableId.toString(), by);
};

/** A new order (diners' cart or a waiter). `by` = member key of the diner who sent it, if a diner did. */
export const orderPlaced = (order: IOrderLike, by?: string): void =>
  toStaff(order, RESTAURANT_EVENTS.NEW_ORDER, by);

/** An order's status or items changed. */
export const orderChanged = (order: IOrderLike): void =>
  toStaff(order, RESTAURANT_EVENTS.ORDER_STATUS_UPDATED);
