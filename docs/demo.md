# Three-minute demo

1. Open [the public demo](https://procureflow-k466.onrender.com) and click **Start demo**. The five samples cover every state. Use **View as** to see how permissions change.
2. As **Requester**, choose **New request**. Enter “Monitors for product team”, a business purpose and a supplier. Add two monitors at $249.50 each. Save the draft; the server computes $499.00.
3. Open **Edit draft** to show editable details. Save, then **Submit for approval** and confirm. The item fields are now immutable.
4. Switch **View as** to **Approver**. Approve the request. The activity history identifies Bob's decision.
5. Switch back to **Requester**. Choose **Confirm receipt**, then **All items received**. Refresh the page: data is still present.
6. For a second path, switch to Approver and reject the sample chairs request with feedback. Switch back and copy it to a new draft. The original rejection remains intact.
7. Switch to Viewer. Drafts disappear and business write controls are absent. Direct API attempts are also blocked, as covered in integration tests.
8. Open an incognito browser to see an independent workspace. **Reset demo** restores only the current browser's samples.

## Discuss with a reviewer

- Why is $0.10 × 3 stored as 30 rather than a floating-point dollar amount?
- What stops an API client from forging a workspace or role?
- What happens when approve and reject arrive at the same time?
- What happens after a timed-out request is retried?
- Can a business state change survive if the audit event fails?
- What would you change for real users, notifications and higher write throughput?

## Recording

Browser acceptance tests save video and screenshots under `test-results/`. The repository's `docs/media` contains selected fictional-data screenshots. Raw failure traces and database directories stay out of Git. The public deployment is live and verified; the README links directly to it.
