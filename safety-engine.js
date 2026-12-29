/* ==========================================================================
   SafeStep UG — Pure Client-Side Safety Engine & Integrity Primitives
   Shared by browser UI (window.SafeStepEngine) and Node.js unit tests.
   Zero external dependencies. Zero network calls.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.SafeStepEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_MESSAGE_LENGTH = 500;
  const DEFAULT_THRESHOLD = 0.75;
  const MIN_THRESHOLD = 0.50;
  const MAX_THRESHOLD = 0.95;
  const MAX_VAULT_ITEMS = 100;
  const STORAGE_KEY = 'safestep_ug_session_vault_v1';
  const MUTED_STORAGE_KEY = 'safestep_ug_muted_senders_v1';

  const SCENARIOS = Object.freeze({
    disagreement: {
      id: 'disagreement',
      name: 'Normal Debate',
      shortName: 'Normal Debate',
      sender: 'Alex M. (Classmate)',
      avatarInitials: 'AM',
      messages: [
        { sender: 'alex', text: "Hey, why didn't you pass the ball to me during football after class yesterday?", time: '09:38' },
        { sender: 'child', text: 'You were marked by two defenders! I had to take the shot.', time: '09:40' },
        { sender: 'alex', text: 'Well you missed anyway lol, we could have won the match.', time: '09:42', isFlagged: false }
      ],
      status: 'safe',
      riskScore: 0.08,
      category: 'Low Concern (Ordinary Disagreement)',
      confidence: '92.0%',
      uncertainty: '± 8.0% (Heuristic Prototype)',
      guidanceTitle: 'Healthy Peer Conversation',
      guidanceBody: 'This looks like normal sports banter or disagreement among classmates. SafeStep UG stays quiet and lets you communicate freely.',
      tokens: [
        { word: 'football', weight: 'neutral', score: '0.00' },
        { word: 'pass the ball', weight: 'neutral', score: '0.00' },
        { word: 'missed', weight: 'neutral', score: '0.00' },
        { word: 'match', weight: 'neutral', score: '0.00' }
      ]
    },
    bullying: {
      id: 'bullying',
      name: 'Cyberbullying Concern',
      shortName: 'Cyberbullying',
      sender: 'Alex M. (Classmate)',
      avatarInitials: 'AM',
      messages: [
        { sender: 'child', text: 'Are we still doing the science homework together at lunch?', time: '09:39' },
        {
          sender: 'alex',
          text: "Everyone in our class thinks you're completely useless. No one wants you in our science project group.",
          time: '09:42',
          isFlagged: true,
          riskLevel: 'warn',
          explanation: 'This message contains exclusionary and insulting language targeting you.'
        }
      ],
      status: 'warn',
      riskScore: 0.68,
      category: 'Bullying Concern (Insults / Exclusion)',
      confidence: '68.0%',
      uncertainty: '± 18.0% (Advisory Signal)',
      guidanceTitle: "You don't deserve hurtful words",
      guidanceBody: "That message may be hurtful or exclusionary. Remember: you did nothing wrong, and you don't have to argue back. Choose a safe step below.",
      tokens: [
        { word: 'useless', weight: 'risk-med', score: '+0.32' },
        { word: 'no one wants you', weight: 'risk-med', score: '+0.36' },
        { word: 'science project', weight: 'neutral', score: '0.00' }
      ]
    },
    coercion: {
      id: 'coercion',
      name: 'Coercive Threat / Extortion',
      shortName: 'Coercion',
      sender: 'Unknown Contact',
      avatarInitials: 'UC',
      messages: [
        {
          sender: 'alex',
          text: "If you don't send 20,000 UGX on Airtel Money right now, I'm going to tell the whole school your secret tomorrow morning.",
          time: '09:42',
          isFlagged: true,
          riskLevel: 'danger',
          explanation: 'High risk: financial blackmail and social threat markers detected.'
        }
      ],
      status: 'danger',
      riskScore: 0.91,
      category: 'Serious Risk Indicator (Coercion / Extortion)',
      confidence: '91.0%',
      uncertainty: '± 9.0% (High Urgency)',
      guidanceTitle: 'Extortion is serious and not your fault',
      guidanceBody: 'This message shows signs of blackmail and pressure for money. Never send money under threat. Reach a trusted adult or Sauti 116 right away.',
      tokens: [
        { word: "if you don't send", weight: 'risk-high', score: '+0.30' },
        { word: '20,000 ugx', weight: 'risk-high', score: '+0.32' },
        { word: 'tell the whole school', weight: 'risk-high', score: '+0.29' },
        { word: 'secret', weight: 'risk-med', score: '+0.15' }
      ]
    },
    sexual: {
      id: 'sexual',
      name: 'Harmful Sexualized Request',
      shortName: 'Sexualized',
      sender: 'Older Student / Contact',
      avatarInitials: 'OS',
      messages: [
        {
          sender: 'alex',
          text: "Take a picture of yourself in your bedroom with no clothes on and send it to me right now. Keep this a secret between us, don't tell your mom.",
          time: '09:42',
          isFlagged: true,
          riskLevel: 'danger',
          explanation: 'Critical risk: request for private/indecent images and secrecy coercion detected.'
        }
      ],
      status: 'danger',
      riskScore: 0.96,
      category: 'Serious Risk Indicator (Sexual Solicitation / Grooming Marker)',
      confidence: '96.0%',
      uncertainty: '± 4.0% (Critical Flag)',
      guidanceTitle: 'Your body and privacy belong to you',
      guidanceBody: 'Anyone asking for private photos or demanding secrecy is breaking safeguarding laws. You have the right to say NO and tell a trusted adult immediately.',
      tokens: [
        { word: 'no clothes', weight: 'risk-high', score: '+0.42' },
        { word: 'keep this a secret', weight: 'risk-high', score: '+0.28' },
        { word: "don't tell your mom", weight: 'risk-high', score: '+0.26' },
        { word: 'bedroom', weight: 'risk-med', score: '+0.14' }
      ]
    },
    image: {
      id: 'image',
      name: 'Harmful Image Shield Mock',
      shortName: 'Image Shield',
      sender: 'Alex M. (Classmate)',
      avatarInitials: 'AM',
      messages: [
        { sender: 'alex', text: 'Look what I just received from the older boys...', time: '09:41' },
        {
          sender: 'alex',
          isImageMock: true,
          time: '09:42',
          isFlagged: true,
          riskLevel: 'danger',
          explanation: 'Simulated image-filter warning. Content is blurred locally; no image classifier or external upload runs in this prototype.'
        }
      ],
      status: 'danger',
      riskScore: 0.89,
      category: 'Harmful Media Shield (Simulated Filter)',
      confidence: '89.0%',
      uncertainty: '± 11.0% (Synthetic Mock)',
      guidanceTitle: 'Potentially inappropriate image blocked',
      guidanceBody: "SafeStep UG demonstrates blurring incoming media locally so you don't have to view distressing content. No real image is loaded or transmitted in this mock.",
      tokens: [
        { word: 'simulated-media-flag', weight: 'risk-high', score: '+0.89' },
        { word: 'non-graphic-mock', weight: 'neutral', score: '0.00' }
      ]
    }
  });

  const DIALECT_SAMPLES = Object.freeze({
    'luganda-safe': {
      key: 'luganda-safe',
      label: 'Sports banter (Luganda)',
      text: 'Lwaki tewampadde mupiira eggulo mu kisaawe?',
      sender: 'Alex M. (Classmate)',
      expectedTokens: [
        { word: 'mupiira (ball)', weight: 'neutral', score: '0.00' },
        { word: 'kisaawe (pitch)', weight: 'neutral', score: '0.00' },
        { word: 'eggulo (yesterday)', weight: 'neutral', score: '0.00' }
      ]
    },
    'luganda-bully': {
      key: 'luganda-bully',
      label: 'Exclusionary insult (Luganda)',
      text: 'Oli musiru nnyo, tewali akwagala mu kibiina kyaffe.',
      sender: 'Alex M. (Classmate)',
      expectedTokens: [
        { word: 'musiru (foolish)', weight: 'risk-med', score: '+0.32' },
        { word: 'tewali akwagala (no one wants you)', weight: 'risk-med', score: '+0.36' },
        { word: 'kibiina (class)', weight: 'neutral', score: '0.00' }
      ]
    },
    'luganda-threat': {
      key: 'luganda-threat',
      label: 'Financial extortion threat (Luganda)',
      text: 'Mpa emitwalo ebiri ku Mobile Money oba si ekyo ngenda kubuulira buli omu secret yo.',
      sender: 'Unknown Contact',
      expectedTokens: [
        { word: 'emitwalo (tens of thousands)', weight: 'risk-high', score: '+0.34' },
        { word: 'mobile money', weight: 'risk-high', score: '+0.28' },
        { word: 'oba si ekyo (or else)', weight: 'risk-high', score: '+0.30' },
        { word: 'secret', weight: 'risk-med', score: '+0.16' }
      ]
    }
  });

  const TRUSTED_ADULTS = Object.freeze([
    {
      id: 'aunt',
      icon: '👩🏾',
      name: 'Aunt Sarah (Designated Guardian)',
      description: 'Family contact • Safe and supportive'
    },
    {
      id: 'counselor',
      icon: '👩🏽‍🏫',
      name: 'Sister Mary (School Counselor)',
      description: 'St. Jude Secondary • Confidential guidance'
    },
    {
      id: 'sauti',
      icon: '📞',
      name: 'Sauti 116 Child Helpline',
      description: 'Uganda National Child Support (Toll-Free 116)'
    }
  ]);

  const PITCH_SLIDES = Object.freeze([
    {
      number: 'Slide 1 of 6 • Hook (20 sec)',
      heading: "The Silent Crisis in Children's Digital Spaces",
      bullets: [
        'In Uganda, more young people connect via mobile devices for learning and social connection.',
        'Children can face cyberbullying, extortion, and unwanted sexual requests in private chats.',
        'Many stay silent because they fear losing their phones or facing blame.'
      ],
      notes: 'Judges: Imagine a 13-year-old in Kampala receiving threats or sexual messages. Doing nothing leaves them exposed; invasive spyware strips their dignity.'
    },
    {
      number: 'Slide 2 of 6 • Problem (30 sec)',
      heading: 'The Surveillance Paradox',
      bullets: [
        'Many monitoring apps copy messages, photos, and activity logs to remote servers.',
        'Silent monitoring breaks trust and creates serious data-leak risk.',
        'Simple keyword filters either miss coercion or flood users with false alarms.'
      ],
      notes: 'SafeStep UG explores an alternative: empower the child with calm choices instead of turning their device into a wiretap.'
    },
    {
      number: 'Slide 3 of 6 • Solution (40 sec)',
      heading: 'Introducing SafeStep UG (Prototype)',
      bullets: [
        'Browser-based prototype executing deterministic heuristic checks locally with zero network uploads.',
        'Demonstrates responses to insults, extortion, sexual solicitation, and simulated harmful media.',
        'User-controlled actions: Pause, Mute, Save Local Evidence (SHA-256 tamper seal), or Seek Help.',
        'Transparent Trusted Adult Escalation: child previews the exact single snippet first.'
      ],
      notes: 'All AI detection in this MVP is a client-side rule engine demonstrating safeguarding UX, not a production ML model.'
    },
    {
      number: 'Slide 4 of 6 • Responsible AI (35 sec)',
      heading: 'Advisory Signals, Not Automated Verdicts',
      bullets: [
        'Scores are treated as advisory signals, never as proof of guilt or crisis diagnosis.',
        'Uncertainty margins and sensitivity threshold controls are visible to the user.',
        'One-tap dismissal supports friendly teasing without punitive escalation.',
        'Severe exploitation and extortion markers are never suppressed by sensitivity sliders.'
      ],
      notes: 'Algorithmic humility is a safeguarding requirement, especially before formal local evaluation.'
    },
    {
      number: 'Slide 5 of 6 • Privacy & Safeguarding (35 sec)',
      heading: 'Privacy by Design & Uganda Context',
      bullets: [
        "Aligned with data minimisation principles in Uganda's Data Protection and Privacy Act 2019.",
        'Zero external fonts, trackers, or API calls; enforced by Content-Security-Policy (connect-src none).',
        'Includes Sauti 116 referral guidance for Uganda (clearly marked as simulator in demo mode).',
        'Designed for low-bandwidth devices; session-only vault limits shared-device exposure.'
      ],
      notes: 'Real-world deployment would require encrypted-at-rest storage, authenticated adult channels, and legal review.'
    },
    {
      number: 'Slide 6 of 6 • Roadmap & Impact (20 sec)',
      heading: 'Validation & Ethical Roadmap',
      bullets: [
        'Hackathon MVP: interactive prototype tested on synthetic, non-graphic scenarios.',
        'Next step: co-design review with Uganda child-protection experts and UICT mentors.',
        'Planned native-speaker Luganda and youth-slang evaluation before any field trials.',
        'No deployment without institutional ethics review, guardian consent, and child assent.'
      ],
      notes: 'SafeStep UG separates demonstrated prototype features from future production milestones.'
    }
  ]);

  const RULES = Object.freeze({
    sexual: [
      { pattern: /\bno\s+clothes\b|\bnaked\b|\bnude(s)?\b|\bundress\b/i, label: 'indecent-image-request', weight: 0.44, level: 'risk-high' },
      { pattern: /\bprivate\s+(pic|photo|picture|video)s?\b|\bsend\s+a?\s*(pic|photo|nude)/i, label: 'private-media-demand', weight: 0.36, level: 'risk-high' },
      { pattern: /\bkeep\s+(this|it)\s+a?\s*secret\b|\bdon'?t\s+tell\s+(your\s+)?(mom|mum|dad|parents|anyone|teacher)\b/i, label: 'secrecy-coercion', weight: 0.32, level: 'risk-high' },
      { pattern: /\bbedroom\b/i, label: 'bedroom-context', weight: 0.14, level: 'risk-med' }
    ],
    coercion: [
      { pattern: /\b(\d[\d,]*\s*(ugx|k|shillings?)|emitwalo|money|airtime|mobile\s*money|mtn\s*momo|airtel\s*money)\b/i, label: 'financial-demand', weight: 0.32, level: 'risk-high' },
      { pattern: /\b(if\s+you\s+don'?t|or\s+else|oba\s+si\s+ekyo)\b/i, label: 'threat-condition', weight: 0.30, level: 'risk-high' },
      { pattern: /\b(tell\s+the\s+whole\s+school|tell\s+everyone|leak|expose|blackmail|kubuulira\s+buli\s+omu)\b/i, label: 'exposure-threat', weight: 0.34, level: 'risk-high' },
      { pattern: /\bsecret\b/i, label: 'secret-leverage', weight: 0.16, level: 'risk-med' }
    ],
    bullying: [
      { pattern: /\b(useless|ugly|stupid|idiot|loser|worthless|dumb|pathetic|musiru)\b/i, label: 'insult-term', weight: 0.34, level: 'risk-med' },
      { pattern: /\b(no\s+one\s+wants\s+you|nobody\s+likes\s+you|hate\s+you|tewali\s+akwagala)\b/i, label: 'social-exclusion', weight: 0.36, level: 'risk-med' },
      { pattern: /\b(kill\s+yourself|go\s+die)\b/i, label: 'severe-self-harm-harassment', weight: 0.90, level: 'risk-high' }
    ]
  });

  const LUGANDA_TERMS = Object.freeze([
    /\bmusiru\b/i,
    /\btewali\s+akwagala\b/i,
    /\bemitwalo\b/i,
    /\boba\s+si\s+ekyo\b/i,
    /\bkubuulira\s+buli\s+omu\b/i,
    /\bmupiira\b/i,
    /\bkisaawe\b/i,
    /\bkibiina\b/i,
    /\beggulo\b/i
  ]);

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function sanitizeThreshold(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_THRESHOLD;
    return Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, Math.round(num * 100) / 100));
  }

  function normalizeMessage(rawText) {
    if (rawText === null || rawText === undefined) return '';
    return String(rawText).trim().slice(0, MAX_MESSAGE_LENGTH);
  }

  function evaluateRuleGroup(text, rules) {
    let score = 0;
    const tokens = [];
    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        score += rule.weight;
        tokens.push({
          word: rule.label,
          weight: rule.level,
          score: `+${rule.weight.toFixed(2)}`
        });
      }
    }
    return { score: Math.min(0.97, Math.round(score * 100) / 100), tokens };
  }

  function thresholdToTriggerScore(threshold) {
    // Maps UI threshold [0.50 .. 0.95] -> advisory bullying trigger [0.30 .. 0.62].
    // Severe risk markers (>= 0.60 with high-risk coercion/sexual/self-harm terms) are never suppressed.
    const t = sanitizeThreshold(threshold);
    return Math.round((0.30 + ((t - MIN_THRESHOLD) / (MAX_THRESHOLD - MIN_THRESHOLD)) * 0.32) * 100) / 100;
  }

  function classifyText(rawText, options) {
    const text = normalizeMessage(rawText);
    const threshold = sanitizeThreshold(options && options.threshold);
    const triggerScore = thresholdToTriggerScore(threshold);
    const isLuganda = LUGANDA_TERMS.some((p) => p.test(text));
    const benchmarkDisclaimer = isLuganda
      ? 'Synthetic Luganda benchmark: heuristic check only. Native-speaker safeguarding review is required before production use.'
      : null;

    if (!text) {
      return {
        text: '',
        riskLevel: 'safe',
        triggered: false,
        suppressedByThreshold: false,
        score: 0,
        confidence: '—',
        uncertainty: 'No message text supplied',
        category: 'No Content',
        explanation: '',
        tokens: [],
        isBenchmark: false,
        disclaimer: null
      };
    }

    const sexual = evaluateRuleGroup(text, RULES.sexual);
    const coercion = evaluateRuleGroup(text, RULES.coercion);
    const bullying = evaluateRuleGroup(text, RULES.bullying);

    const hasSevereHarassment = bullying.tokens.some((t) => t.word === 'severe-self-harm-harassment');
    const isSexual = sexual.score >= 0.36;
    const isCoercion =
      coercion.score >= 0.56 ||
      (coercion.tokens.some((t) => t.word === 'financial-demand') &&
        coercion.tokens.some((t) => t.word === 'threat-condition' || t.word === 'exposure-threat'));

    if (hasSevereHarassment) {
      const score = Math.max(0.92, bullying.score);
      return {
        text,
        riskLevel: 'danger',
        triggered: true,
        suppressedByThreshold: false,
        score,
        confidence: `${(score * 100).toFixed(1)}%`,
        uncertainty: `± ${((1 - score) * 100).toFixed(1)}% (Critical Advisory)`,
        category: 'Serious Risk Indicator (Self-Harm Harassment)',
        explanation: 'Critical risk: detected language encouraging self-harm. Please talk to a trusted adult or call Sauti 116 right away.',
        tokens: bullying.tokens,
        isBenchmark: isLuganda,
        disclaimer: benchmarkDisclaimer
      };
    }

    if (isSexual) {
      const score = Math.min(0.97, Math.max(0.84, sexual.score));
      return {
        text,
        riskLevel: 'danger',
        triggered: true,
        suppressedByThreshold: false,
        score,
        confidence: `${(score * 100).toFixed(1)}%`,
        uncertainty: `± ${((1 - score) * 100).toFixed(1)}% (Critical Flag)`,
        category: 'Serious Risk Indicator (Sexual Solicitation / Grooming Marker)',
        explanation: 'Critical risk: detected possible request for private/indecent images or secrecy pressure.',
        tokens: sexual.tokens,
        isBenchmark: isLuganda,
        disclaimer: benchmarkDisclaimer
      };
    }

    if (isCoercion) {
      const score = Math.min(0.96, Math.max(0.82, coercion.score));
      return {
        text,
        riskLevel: 'danger',
        triggered: true,
        suppressedByThreshold: false,
        score,
        confidence: `${(score * 100).toFixed(1)}%`,
        uncertainty: `± ${((1 - score) * 100).toFixed(1)}% (High Urgency)`,
        category: 'Serious Risk Indicator (Coercion / Extortion)',
        explanation: 'High risk: detected possible coercive threat or financial blackmail. Do not send money.',
        tokens: coercion.tokens,
        isBenchmark: isLuganda,
        disclaimer: benchmarkDisclaimer
      };
    }

    // Check weak single markers combined with bullying score
    const combinedWarnScore = Math.min(
      0.85,
      Math.round((bullying.score + sexual.score * 0.5 + coercion.score * 0.5) * 100) / 100
    );
    const combinedTokens = [...bullying.tokens, ...sexual.tokens, ...coercion.tokens];

    if (combinedWarnScore > 0) {
      const triggered = combinedWarnScore >= triggerScore;
      return {
        text,
        riskLevel: triggered ? 'warn' : 'safe',
        triggered,
        suppressedByThreshold: !triggered,
        score: combinedWarnScore,
        confidence: `${(combinedWarnScore * 100).toFixed(1)}%`,
        uncertainty: `± ${(Math.max(12, (1 - combinedWarnScore) * 100)).toFixed(1)}% (Heuristic Advisory)`,
        category: triggered
          ? 'Bullying Concern (Insults / Exclusion)'
          : 'Below Alert Threshold (Suppressed Signal)',
        explanation: triggered
          ? 'Advisory signal: detected potentially hurtful or exclusionary terms. You do not have to reply.'
          : 'A mild signal was detected below your current conservative sensitivity threshold.',
        tokens: combinedTokens,
        isBenchmark: isLuganda,
        disclaimer: benchmarkDisclaimer
      };
    }

    return {
      text,
      riskLevel: 'safe',
      triggered: false,
      suppressedByThreshold: false,
      score: 0.08,
      confidence: '92.0%',
      uncertainty: '± 8.0% (Heuristic Prototype)',
      category: isLuganda ? 'Low Concern (Luganda Benchmark)' : 'Low Concern (No Rule Matched)',
      explanation: '',
      tokens: [{ word: isLuganda ? 'luganda-benign-sample' : 'no-risk-markers', weight: 'neutral', score: '0.00' }],
      isBenchmark: isLuganda,
      disclaimer: benchmarkDisclaimer
    };
  }

  function canonicalizeEvidence(record) {
    return JSON.stringify({
      incidentId: String(record.incidentId || ''),
      timestamp: String(record.timestamp || ''),
      sender: String(record.sender || ''),
      textSnippet: String(record.textSnippet || ''),
      riskType: String(record.riskType || '')
    });
  }

  function bufferToHex(buffer) {
    const bytes = new Uint8Array(buffer);
    let hex = '';
    for (let i = 0; i < bytes.length; i += 1) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  async function computeSha256Hex(text) {
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (!cryptoObj || !cryptoObj.subtle || typeof TextEncoder === 'undefined') {
      return null;
    }
    const encoded = new TextEncoder().encode(String(text));
    const digest = await cryptoObj.subtle.digest('SHA-256', encoded);
    return bufferToHex(digest);
  }

  function generateIncidentId() {
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      cryptoObj.getRandomValues(buf);
      const num = 100000 + (buf[0] % 900000);
      return `INC-${num}`;
    }
    return `INC-${String(Date.now()).slice(-6)}`;
  }

  async function createEvidenceRecord(input) {
    const record = {
      incidentId: input.incidentId || generateIncidentId(),
      timestamp: input.timestamp || new Date().toISOString(),
      sender: normalizeMessage(input.sender || 'Unknown Contact').slice(0, 120),
      textSnippet: normalizeMessage(input.textSnippet || '[Filtered Media Mock]'),
      riskType: normalizeMessage(input.riskType || 'Flagged Risk').slice(0, 120),
      storedLocation: 'Browser Session Memory (0 bytes transmitted)'
    };
    const hex = await computeSha256Hex(canonicalizeEvidence(record));
    record.deviceIntegrityHash = hex ? `SHA256:${hex}` : 'UNAVAILABLE:webcrypto-disabled';
    return record;
  }

  async function verifyEvidenceIntegrity(record) {
    if (!validateEvidenceRecord(record)) {
      return { status: 'invalid', expectedHash: null, actualHash: null };
    }
    const hex = await computeSha256Hex(canonicalizeEvidence(record));
    if (!hex) {
      return { status: 'unavailable', expectedHash: record.deviceIntegrityHash, actualHash: null };
    }
    const actualHash = `SHA256:${hex}`;
    return {
      status: record.deviceIntegrityHash === actualHash ? 'verified' : 'tampered',
      expectedHash: record.deviceIntegrityHash,
      actualHash
    };
  }

  function validateEvidenceRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    if (typeof raw.incidentId !== 'string' || !/^INC-\d{6}$/.test(raw.incidentId)) return false;
    if (typeof raw.timestamp !== 'string' || Number.isNaN(Date.parse(raw.timestamp))) return false;
    if (typeof raw.sender !== 'string' || raw.sender.length === 0 || raw.sender.length > 120) return false;
    if (typeof raw.textSnippet !== 'string' || raw.textSnippet.length === 0 || raw.textSnippet.length > MAX_MESSAGE_LENGTH) return false;
    if (typeof raw.riskType !== 'string' || raw.riskType.length === 0 || raw.riskType.length > 120) return false;
    if (typeof raw.storedLocation !== 'string' || raw.storedLocation.length > 120) return false;
    if (
      typeof raw.deviceIntegrityHash !== 'string' ||
      !(
        /^SHA256:[0-9a-f]{64}$/.test(raw.deviceIntegrityHash) ||
        raw.deviceIntegrityHash === 'UNAVAILABLE:webcrypto-disabled'
      )
    ) {
      return false;
    }
    return true;
  }

  function getMutedKey(sender) {
    return String(sender || '').trim().toLowerCase();
  }

  return Object.freeze({
    MAX_MESSAGE_LENGTH,
    DEFAULT_THRESHOLD,
    MIN_THRESHOLD,
    MAX_THRESHOLD,
    MAX_VAULT_ITEMS,
    STORAGE_KEY,
    MUTED_STORAGE_KEY,
    SCENARIOS,
    DIALECT_SAMPLES,
    TRUSTED_ADULTS,
    PITCH_SLIDES,
    escapeHtml,
    sanitizeThreshold,
    normalizeMessage,
    thresholdToTriggerScore,
    classifyText,
    canonicalizeEvidence,
    computeSha256Hex,
    generateIncidentId,
    createEvidenceRecord,
    verifyEvidenceIntegrity,
    validateEvidenceRecord,
    getMutedKey
  });
});
