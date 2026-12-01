import { gridPageInit, parseQueryString } from "@serenity-is/corelib";
import { OrderGrid } from "./OrderGrid";

export default async () => {
    // the quick filters of a grid that defers its initialization are there once it is initialized
    const orderGrid = await gridPageInit(OrderGrid).initAsync();
    const q = parseQueryString() as any;
    if (q.shippingState?.length) {
        orderGrid.set_shippingState(parseInt(q.shippingState, 10));
    }
}