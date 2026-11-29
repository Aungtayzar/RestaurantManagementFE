# Order cancellation checklist

1. **Implement and verify the Laravel cancellation transaction.** Add the status, permission, endpoint, and nullable audit reason. Feature tests cover eligible statuses, dine-in table reuse, takeaway, preserved order snapshots, reason validation, admin and branch manager access, active-account checks, cashier and kitchen denial, branch isolation, and completed or repeated cancellation. Exercise payment-first and cancellation-first paths and verify no duplicate transition or payment. For concurrent execution, run an integration check on the deployment database if it differs from the in-memory SQLite test database.
2. **Expose cancellation in Orders.** Depends on task 1. Add the detail response fields and list filter, wire `src/api/orders.js` into the confirmation flow, and add the Cancelled tab and badge. Test a successful cancellation, history details, permissions and eligibility, duplicate-click prevention, server validation, and stale-state reconciliation. Verify keyboard and tablet interaction.

**Checkpoint after tasks 1 and 2.** Cancel a dine-in order from Orders, confirm it moves to Cancelled with the saved audit details, and assign the same table to a new order in POS.

3. **Synchronize the Kitchen Display and check reporting.** Depends on tasks 1 and 2. Test that a ticket removed by a remote cancellation disappears on the next refresh, stale kitchen actions reconcile, and changing branches or leaving the view does not apply old results. Add reporting coverage for active counts, historical Ready work, and collected sales.

**Release checkpoint.** Run focused Laravel feature tests for workflow, order creation, and kitchen and payment reporting, plus `vendor/bin/pint --dirty --format agent`. Run frontend `npm run lint`, focused Vitest suites for orders and kitchen, and `npm run build`. Inspect both Git diffs, including lint fixes. Verify a cancellation across two devices and confirm the production permission grant step.
