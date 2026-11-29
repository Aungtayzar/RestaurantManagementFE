# Order cancellation implementation plan

## Proposed first release

Allow active admins and branch managers to cancel an entire unpaid Submitted Order from Order Details. The eligible statuses are Pending, Preparing, and Ready. Require a reason and retain the order, its submitted prices and quantities, and the identity and time of the cancellation. A Cancelled order is terminal. Completed orders belong to a future refund workflow. The proposed roles and eligible statuses are business decisions to confirm before implementation.

## API and data

- Add `POST /api/orders/{order}/cancel` with `{ "reason": "Customer left" }`. Return the updated order in the existing `data` envelope. Use `422` for an empty, whitespace-only, or over-limit reason (proposed limit of 255 characters), `403` for missing permission or inactive accounts, and `404` for out-of-branch access by managers.
- Add `orders.cancel` to the role seeder and grant it to admins and managers. Apply the existing active-user and branch rules through `OrderPolicy`. Apply permission grants in existing environments before releasing the UI.
- Add `cancelled` to `OrderStatus`. Keep the kitchen endpoint restricted to Preparing and Ready targets. Use the order row lock shared by payment and kitchen transitions. Within one transaction, confirm eligibility, set the status, record the transition and reason, and release occupancy by order ID. Reuse `order_status_transitions` for previous status, actor, and timestamp, with a nullable `reason` column for existing transitions.
- Return `409` when payment has already completed the order or it is already Cancelled. If payment and cancellation race, whichever commits first determines the result. A repeat request must leave the original reason and audit entry intact. Refresh after a conflict or an uncertain network result before asking the operator to retry.
- Include cancellation reason, actor, and branch-local timestamp on the order detail response. Allow `GET /api/orders?status=cancelled` and include the Cancelled count in the summary. Keep Cancelled outside the default active order query.

## Staff workflow

- Add a **Cancel order** action to Order Details for authorized staff on eligible orders. Reuse the existing dialog and button patterns for confirmation. Show the order number, require a reason, keep the reason on validation or network errors, and disable submission while saving. After success, refresh the active list and counts. Add a **Cancelled** tab and show the audit details when staff reopen the order.
- Add a short, branch-scoped background refresh to the Kitchen Display. Start with a proposed 10-second interval while the view is visible. Reuse its silent refresh and request sequencing, clean up the timer on unmount, and reconcile immediately after a stale kitchen action. This removes cancelled tickets from other devices without waiting for a manual refresh.
- Verify that a dine-in table becomes assignable after cancellation. Preserve submitted totals and table details in order history. Payment reporting stays based on recorded completed payments. Kitchen reports retain actual work already recorded, including Ready events, while live counts exclude Cancelled. Confirm this interpretation with operations if Ready cancellations are allowed.

## Implementation order

See [implementation checklist](todo.md). Ship the API and permissions first, then the Orders workflow and kitchen refresh together so staff can see the operational effects of cancelling an order.
