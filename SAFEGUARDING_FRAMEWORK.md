# SafeStep UG: Child Safeguarding & Privacy Governance Framework

> **Reference Context:** UCC Testbed Hackathon 2026 (Prototype)  
> **Applicable Uganda Frameworks:** Data Protection and Privacy Act (2019), Computer Misuse (Amendment) Act (2022), Children Act (Cap 59, as amended), UCC Child Online Protection (COP) Guidelines  

> **Implementation note:** This document describes both the safeguarding principles guiding SafeStep UG and the specific gaps between the current browser prototype and a production service.

---

## 1. Guiding Safeguarding Principles

### 1.1 Child Agency Over Surveillance
Covert monitoring tools erode trust and push children toward unmonitored devices or hidden accounts. SafeStep UG keeps the child in control:
- Alerts are calm, advisory, and actionable.
- The child decides whether to pause, mute, save a local record, dismiss a false alarm, or preview a message for a trusted adult.

### 1.2 Data Minimisation by Design
Under Section 3 of Uganda’s *Data Protection and Privacy Act, 2019*, personal data should be limited to what is necessary:
- **Zero Cloud Ingestion (Implemented in Prototype):** `safety-engine.js` runs entirely in the browser. A strict Content-Security-Policy (`connect-src 'none'`) blocks `fetch`, `XMLHttpRequest`, and `WebSocket` calls from the application.
- **No External Trackers or Fonts (Implemented):** External CDN font requests were removed so loading the page does not share visitor IP addresses or timing metadata with third parties.
- **Session-Only Vault (Implemented with Honest Limitation):** Demo evidence records are stored in `sessionStorage` and cleared when the browser tab closes. Records are **not encrypted at rest** in the browser prototype, and exported JSON files are plaintext. Do not enter real children's personal data.

### 1.3 Dignity & Non-Shaming Communication
Messages about harassment, extortion, or solicitation use supportive phrasing:
- Avoid blaming or punitive warnings.
- Remind the child: *"You didn't do anything wrong, and you don't have to reply."*
- Provide a guided breathing pause before the child chooses a next step.

### 1.4 Algorithmic Humility & Honest Prototype Labeling
Automated text checks make mistakes and can misread peer humor or local slang.
- Detection in the current MVP is a **deterministic client-side rule engine**, not a trained machine-learning model.
- Scores are labeled as **"Advisory Signals"**, never verdicts or proof of guilt.
- Users can dismiss bullying alerts as friendly teasing or adjust the sensitivity threshold.
- **Safety invariant:** High-severity markers (sexual solicitation, extortion threats, self-harm harassment) are never suppressed by the conservative sensitivity setting.

---

## 2. Trusted Adult Escalation & Evidence Integrity

```mermaid
sequenceDiagram
    autonumber
    actor Child as Child User
    participant App as SafeStep UG (Browser Prototype)
    participant Vault as Session Vault (SHA-256)
    actor Adult as Trusted Adult / Sauti 116 (Simulated)

    Note over Child, App: Synthetic harmful message displayed
    App->>Child: Calm advisory alert with safe choices
    Child->>App: Clicks "Save Local Evidence"
    App->>Vault: Computes real Web Crypto SHA-256 hash over canonical JSON
    Child->>App: Clicks "Talk to Someone I Trust"
    App->>Child: Selects Guardian, Counselor, or Sauti 116
    App->>Child: Shows Transparent Preview (recipient, single snippet, sender, time, note)
    Child->>App: Clicks "Simulate Send Request (Demo)"
    Note over App: Prototype stops locally; 0 bytes transmitted
```

### 2.1 Transparent Preview
Before sharing in the planned production flow (and in the current demo preview), the child reviews:
1. Recipient name and relationship.
2. Only the single flagged message snippet.
3. Sender label and timestamp.
4. Optional note written by the child.

No other messages, photos, or browsing history are included.

### 2.2 Tamper-Evident Integrity Hashing
- Each saved incident computes a real `SHA-256` digest via the browser Web Crypto API (`crypto.subtle.digest`) over canonical JSON (`incidentId`, `timestamp`, `sender`, `textSnippet`, `riskType`).
- Incident IDs use `crypto.getRandomValues` instead of `Math.random()`.
- Users can click **Verify Seal** inside the vault to recompute the digest and detect edits.
- If opened on an insecure origin where Web Crypto is unavailable, the vault states `UNAVAILABLE:webcrypto-disabled` rather than fabricating a hash.
- **Production requirement:** Hashes detect accidental or naive edits, not malicious replacement by someone with device access. Production custody requires OS keystore encryption, signed timestamps, and authenticated server handoff only upon explicit child confirmation.

### 2.3 Real Crisis Clarification
- Every escalation button and the Sauti 116 modal explicitly state **(Demo / Simulator)** so no user mistakes a simulated workflow for a live emergency report.
- Direct `tel:116` links are provided for users on mobile devices in Uganda who genuinely need Sauti 116.

---

## 3. Uganda Legal & Regulatory Alignment

| Ugandan Law / Policy | Requirement Summary | Current Prototype Alignment | Production Gap |
|---|---|---|---|
| **Data Protection and Privacy Act, 2019** (Section 3) | Data minimisation, security safeguards, lawful processing of children's data. | Local-only processing, `connect-src 'none'` CSP, zero external trackers, session-only demo vault. | Requires DPIA, privacy notice, encrypted-at-rest storage, and lawful consent/assent records. |
| **Computer Misuse (Amendment) Act, 2022** (Section 26B) | Addresses offensive communication, cyber harassment, and extortion. | Demonstrates risk flags and guidance for harassment and Mobile Money extortion without spyware. | Requires validated classifiers and formal reporting pathways. |
| **UCC Child Online Protection (COP) Guidelines** | Safer, empowering digital spaces for children. | Age-appropriate guidance, non-shaming wording, Sauti 116 referral link. | Requires child-psychologist copy review and pilot testing. |
| **Children Act (Cap 59, as amended)** | Protection from abuse, exploitation, and harm. | Escalation UI previewing Sauti 116 support. | Requires live safeguarding SOPs and verified partner escalation channels. |

---

## 4. Multilingual & Luganda Evaluation Status

- The **Luganda Evaluation Lab** contains **three synthetic phrases** checked by basic rules.
- **No claim of reliable Luganda or multilingual detection is made.** Every non-English benchmark result displays an explicit warning that native-speaker safeguarding review is required before real-world use.

---

## 5. Validation Roadmap Before Field Deployment

1. **Expert Safeguarding Review:** Review all user-facing language and escalation flows with Uganda Child Rights NGO Network (UCRNN), Sauti 116 stakeholders, and child psychologists.
2. **Multilingual Corpus & Evaluation:** Build ethically sourced, native-speaker-reviewed Luganda, English, and youth-slang evaluation sets with measured precision/recall and false-positive rates.
3. **Security Architecture for Production:** Add OS-level encrypted storage, authenticated guardian/counselor escalation APIs with server-side RBAC, audit logs for sensitive actions, rate limiting, and independent penetration testing.
4. **Ethics & Controlled Pilot:** Obtain IRB ethical clearance, guardian consent, and child assent before any pilot with Ugandan schools.

---

*Document Version 1.1 — Aligned with repository implementation*
