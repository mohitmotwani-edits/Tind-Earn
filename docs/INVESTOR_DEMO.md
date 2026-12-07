# Investor demonstration guide

Run `npm install`, `npm run setup`, then `npm run dev`. Open http://localhost:3000/demo. On PowerShell, use `npm.cmd` if the execution policy blocks `npm.ps1`.

Use two separate browser profiles or a normal and private window for Student and Business. Accounts share a session within the same browser profile; use separate profiles to show both sides at once.

All people and listings associated with the demo accounts are fictional. Payments and withdrawals are simulations. GPS bypass and time advancement are restricted to designated demo users, employers and shifts in development mode. Ordinary adult accounts cannot use those shortcuts.

| Presenter | Demonstration |
| --- | --- |
| Mr. Jaswant | Landing page, product vision, student and business benefits, team and transparent MVP limitations |
| Harshit Kumawat | Student Explore: pass, undo, save, drag or keyboard apply; switch to list mode; modify weekly classes and personal blocks; toggle Clash Guard |
| Bhakti Bararia | Add a sample project in Portfolio; show readiness changing from 87% to 90%; publish normal and surge shifts as Business; review and accept an applicant; open persistent manager chat |
| Satwik | Student Applications: demo check-in; Business Active shifts: generate OTP; Student: enter OTP, refresh timer, simulate agreed hours, end shift; Business: confirm completion; Student: inspect wallet credit |
| Diya | Business Finance: worker compensation versus employer fee; Admin Finance: actual demo activity and separate hypothetical simulator; default break-even 900 shifts; proposed ₹1,50,000 budget |

## Reliable 3-hour settlement example

1. Start with the seeded student wallet at ₹3,450. Avoid withdrawing funds before this example.
2. Apply to **Campus event photographer** at ₹250/hour for three hours. The default timetable ends at 2 PM; this listing begins at 4 PM. It has a seeded portfolio sample requirement already satisfied.
3. As Business, accept the application. This reserves one position and creates the conversation. The student does not have a confirmed job before acceptance.
4. Send a message in either direction, reload, and show that it remains.
5. As Student, choose **Demo GPS check-in** on the accepted application. No browser location is requested by this shortcut.
6. As Business, generate the OTP in Active shifts. The four-digit code is shown only to that employer. Share it with the presenter playing the student. Do not share screenshots of OTPs with unrelated people.
7. As Student, enter the code and choose **Verify & start shift**. Refresh: the server-recorded start remains.
8. Choose **Simulate agreed hours · demo only**, then **End shift & request confirmation**.
9. Review the provisional ₹750 worker earnings and ₹75 employer fee. As Business, confirm completion and settle. The employer pays ₹825 in demonstration funds.
10. The student wallet becomes ₹4,200, with one shift-earnings entry. Repeating settlement with the same application cannot pay twice. Show a withdrawal simulation separately, clearly saying that no actual transfer occurs.

If using a surge shift, a ₹200 base rate becomes ₹300/hour. Surge affects worker pay; platform commission is still a separate employer expense.

## Matching versus readiness

The shift match score uses skill compatibility (50%), timetable compatibility (25%), city (15%) and category preference (10%) by default. Missing optional city or category data is excluded and remaining weights are normalized. Administrators can configure the weights. Recommendation explanations state the actual matched skills.

Profile readiness is a separate rule: no portfolio items = 58%; otherwise `min(99, 84 + portfolioCount × 3)`. One item gives 87%. This is not an AI assessment of professional competence.

## Reset before a future presentation

Do not reset during an active presentation. Stop the development server, back up the database and private uploads, then explicitly confirm:

```bash
npm run demo:reset -- --confirm-demo-reset
npm run dev
```

The command refuses production use and refuses a reset without the confirmation flag. It resets fictional demo data and refreshes listing dates. Ordinary users are preserved. If demo and ordinary records have shared application history, reset safely refuses to avoid damaging that history. This command is not available through the website.

## Boundaries to state to judges

- No external email, phone, college, business-registration or identity verification is configured.
- Browser GPS is not tamper-proof. Standard check-in requests location once and checks distance, reported accuracy and shift eligibility; it does not continuously track users.
- Demo OTPs are manager-issued attendance codes, not SMS verification.
- Funding, payouts, withdrawals, QR patterns and references never move money.
- The financial simulator and budget are hypothetical planning estimates. They do not represent actual operating costs or revenue forecasts validated by customers.
- College communities are target audiences, not claimed partnerships.
- Commercial launch still requires legal, employment, safeguarding, payment, security and data-protection review.
