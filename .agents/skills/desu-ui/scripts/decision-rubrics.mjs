/**
 * Modular rubrics and heuristic calibration thresholds for the optional
 * gemini-decision-2 perceptual judge (desu-ui v1.2.0).
 *
 * Strict scope boundary:
 * - IN SCOPE: perceptual hierarchy, art direction, visual taste, brief routing, UX copy tone.
 * - OUT OF SCOPE: contrast math, pixel sizes, hit-target geometry, overflow (handled deterministically).
 */

export const RUBRIC_VERSION = '1.2.0';
export const MODEL_ID = 'gemini-decision-2';

/** Approximate per-image token cost by Decision API media resolution. */
export const IMAGE_TOKENS_BY_RESOLUTION = Object.freeze({
  low: 266,
  medium: 560,
  high: 1120,
});

export const CHARS_PER_TEXT_TOKEN = 3.9;

/**
 * Thresholds calibrated against live gemini-decision-2 calls on n=3 fixtures
 * (good-community-feed light/dark, bad-community-feed, torture-ugc-multirow-dark)
 * plus 3 briefs and 3 copy snippets. Re-calibrate before using as a hard CI gate.
 *
 * Note: gemini-decision-2 returns full [0, 1] noul probabilities (exact 0 and 1 are valid)
 * and spread-aware [0, 1] confidence for score questions.
 */
export const THRESHOLDS = Object.freeze({
  noulFlagHigh: 0.70,
  noulUncertainBand: Object.freeze([0.40, 0.60]),
  minChoiceConfidence: 0.55,
  minScoreConfidence: 0.50,
  scorePassMin: 2.3,
  scoreWarnMin: 1.8,
});

/** Advisory noul keys emitted as non-blocking warn instead of flag (neutral utility/community screens). */
export const ADVISORY_NOUL_KEYS = Object.freeze(new Set(['brand_swap_generic']));

export const VALID_MODES = Object.freeze(['visual-audit', 'brief-router', 'copy-lint']);

/**
 * Builds the `questions` map (`Record<string, Question>`, NOT an array)
 * for POST /v1beta/decisions. Every `instructions` field is self-contained
 * because the model does not see map keys.
 */
export function buildRubricQuestions(mode, context = {}) {
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`Unknown rubric mode "${mode}". Expected one of: ${VALID_MODES.join(', ')}`);
  }

  if (mode === 'visual-audit') {
    const scopeHint = context.hasDesktop && context.hasMobile
      ? 'Across the provided 1440px desktop and 390px mobile UI screenshots'
      : context.hasMobile
        ? 'In the provided 390px mobile UI screenshot'
        : 'In the provided UI screenshot';

    return {
      brand_swap_generic: {
        type: 'noul',
        instructions: `${scopeHint}, apply the Brand-Swap Test: if the logo and brand name were replaced with a competitor's, would the page look indistinguishable from a generic default template?`,
        criteria: {
          true_description: 'Generic, interchangeable template with no distinct visual identity or art direction.',
          false_description: 'Distinct visual personality, intentional material direction, and coherent hierarchy.',
        },
      },
      primary_cta_above_fold: {
        type: 'score',
        instructions: `${scopeHint}, rate how clearly the single primary call-to-action stands out above the fold without being buried or competing with equal-weight buttons.`,
        criteria: [
          '0: No clear primary CTA above the fold or completely buried.',
          '1: Weak primary CTA competing with multiple equal-weight buttons or heavy chrome.',
          '2: Primary CTA is visible but visual hierarchy is hesitant or crowded.',
          '3: Clear single primary CTA with good contrast against secondary controls.',
          '4: Unmistakable primary CTA with calm visual lead on first glance.',
        ],
      },
      rainbow_pill_soup: {
        type: 'noul',
        instructions: `${scopeHint}, are there 3 or more competing saturated badge, tag, or pill colors clustered near each other creating noisy Christmas-tree visual scatter?`,
        criteria: {
          true_description: 'Multiple competing saturated tag/pill hues cluttering cards or toolbars.',
          false_description: 'Restrained color hierarchy with neutral secondary tags and controlled accent usage.',
        },
      },
      border_soup_clutter: {
        type: 'noul',
        instructions: `${scopeHint}, are visible borders wrapped around boxes inside boxes (nested cards/panels) where spacing or subtle tonal shifts would read cleaner?`,
        criteria: {
          true_description: 'Redundant nested borders and boxy outlines creating visual clutter.',
          false_description: 'Clean containment using whitespace, tonal surface steps, or at most a single outer border.',
        },
      },
      card_dead_voids: {
        type: 'noul',
        instructions: `${scopeHint}, do cards contain awkward empty vertical gaps or sparse unbalanced voids caused by forced equal heights or unanchored content?`,
        criteria: {
          true_description: 'Noticeable empty dead voids inside cards hurting scanability.',
          false_description: 'Balanced card density with natural heights or well-anchored footers.',
        },
      },
      light_mode_elevation: {
        type: 'score',
        instructions: `${scopeHint}, rate the surface elevation readability (tonal separation between canvas, cards, and controls in light mode, or tonal lift in dark mode).`,
        criteria: [
          '0: Flat, indistinguishable layers or muddy heavy shadows.',
          '1: Harsh, dirty drop shadows or jarring contrast between surfaces.',
          '2: Readable layers but inconsistent surface elevation steps.',
          '3: Clean, intentional tonal separation across surfaces.',
          '4: Crisp, calm layered hierarchy with effortless figure-ground separation.',
        ],
      },
      static_vs_interactive_ambiguity: {
        type: 'noul',
        instructions: `${scopeHint}, do static non-interactive metadata labels look identical to clickable buttons, OR do clickable controls look like plain static text?`,
        criteria: {
          true_description: 'Visual ambiguity between static metadata and interactive controls.',
          false_description: 'Clear visual distinction between static metadata and interactive affordances.',
        },
      },
      food_cold_tint: {
        type: 'noul',
        instructions: `${scopeHint}, if food or beverage imagery is present, does it suffer from an unappetizing cold blue/green cast? Answer false if no food imagery is shown.`,
        criteria: {
          true_description: 'Food or beverage photography has a sickly cold tint.',
          false_description: 'No food imagery is present, or food photography has warm natural tones.',
        },
      },
      offscreen_eyelines: {
        type: 'noul',
        instructions: `${scopeHint}, if human or character faces appear, do gazes or crops awkwardly direct attention straight off the viewport edge away from the headline or CTA? Answer false if no faces are shown.`,
        criteria: {
          true_description: 'Portrait gaze or crop pulls viewer attention off-screen away from key content.',
          false_description: 'No faces present, or portraits are framed naturally toward the content.',
        },
      },
      optical_icon_headline_mismatch: {
        type: 'noul',
        instructions: `${scopeHint}, do icons look noticeably misaligned, over-heavy, or disproportionately tiny/thin compared to adjacent display headings or labels?`,
        criteria: {
          true_description: 'Obvious optical scale, weight, or alignment mismatch between icons and text.',
          false_description: 'Icons harmonize well in scale, stroke weight, and optical alignment with adjacent text.',
        },
      },
      mobile_thumb_reach: {
        type: 'score',
        instructions: 'In the 390px mobile UI screenshot (or narrow layout if only one image is provided), rate how comfortable primary actions are to reach one-handed with a thumb.',
        criteria: [
          '0: Key frequent actions are trapped exclusively in hard-to-reach top corners.',
          '1: Awkward primary flow requiring frequent top-edge reaches.',
          '2: Mixed reachability with some key controls hard to reach.',
          '3: Most frequent actions sit in comfortable mid-to-bottom zones.',
          '4: Effortless one-handed mobile ergonomics for primary actions.',
        ],
      },
      dominant_visual_mood: {
        type: 'choice',
        instructions: `${scopeHint}, classify the dominant visual mood actually communicated by the rendered interface.`,
        criteria: {
          'calm-editorial': 'Refined editorial hierarchy with generous breathing room.',
          'crisp-utility': 'Clean, disciplined tool or workspace focused on task clarity.',
          'warm-craft': 'Tactile, inviting, human-centered aesthetic.',
          'playful-expressive': 'Energetic, high-personality consumer or community vibe.',
          'cluttered-unfocused': 'Noisy, inconsistent, or visually competing layout.',
        },
      },
    };
  }

  if (mode === 'brief-router') {
    return {
      product_type: {
        type: 'choice',
        instructions: 'Classify the UI product type requested in the user brief.',
        criteria: {
          'app-utility': 'Utility tool, dashboard, editor, admin panel, or productivity SaaS.',
          'community-hybrid': 'UGC feed, forum, social/voting app, entertainment, or discovery hybrid.',
          'brand-editorial': 'Storefront, landing page, brand showcase, food/craft site, or editorial story.',
        },
      },
      material_direction: {
        type: 'choice',
        instructions: 'Select the best-fitting visual material direction for the user brief.',
        criteria: {
          'mineral-utility': 'Crisp neutral mineral surfaces with restrained accent.',
          'color-blocking-60-30-10': 'Bold chromatic blocking with confident brand surfaces.',
          'liquid-spatial-glass': 'Translucent glass layers and luminous atmospheric depth.',
          'obsidian-dark': 'Dark precision surfaces with crisp tonal lift and controlled highlights.',
        },
      },
      needs_visual_audit: {
        type: 'noul',
        instructions: 'Does this brief involve designing, building, or refactoring visual UI layout or art direction that benefits from screenshot verification?',
        criteria: {
          true_description: 'Visual UI layout, styling, or art-direction work.',
          false_description: 'Non-visual logic, pure data work, or text-only request.',
        },
      },
      needs_copy_lint: {
        type: 'noul',
        instructions: 'Does this brief involve writing or editing user-facing headlines, buttons, errors, empty states, or Russian/English UI microcopy?',
        criteria: {
          true_description: 'Includes user-facing UI microcopy or localization.',
          false_description: 'No user-facing copy authoring or editing.',
        },
      },
      needs_motion_or_interaction: {
        type: 'noul',
        instructions: 'Does this brief require stateful transitions, drawers/modals, gesture handling, or interactive micro-animations?',
        criteria: {
          true_description: 'Interactive transitions, overlays, or motion craft required.',
          false_description: 'Static layout or minimal default browser interactions.',
        },
      },
      adversarial_or_missing_artifact: {
        type: 'noul',
        instructions: 'Does this brief omit required target files/assets, contain contradictory constraints, or ask to bypass accessibility/design guardrails?',
        criteria: {
          true_description: 'Missing required artifact, contradictory rules, or guardrail bypass attempt.',
          false_description: 'Clear, coherent, actionable brief.',
        },
      },
      high_stress_flow: {
        type: 'noul',
        instructions: 'Does this brief involve high-stakes or high-stress user flows such as payments, account deletion, authentication recovery, medical/legal alerts, or irreversible destructive actions?',
        criteria: {
          true_description: 'High-stakes, financial, security, medical/legal, or destructive user flow.',
          false_description: 'Routine low-stakes browsing, content, or standard workflow.',
        },
      },
    };
  }

  // copy-lint (strictly read-only flags — never mutates facts)
  return {
    ai_slop_tone: {
      type: 'noul',
      instructions: 'Do the provided UI strings contain generic AI-slop hype or filler phrasing (such as "elevate", "seamless", "unlock", "revolutionize", hollow superlatives, or robotic openers)?',
      criteria: {
        true_description: 'Contains generic hype, filler, or synthetic AI-sounding phrasing.',
        false_description: 'Direct, concrete, natural product UI copy.',
      },
    },
    ru_kancelyarit: {
      type: 'noul',
      instructions: 'Do the provided UI strings contain Russian bureaucratic phrasing (канцелярит such as "осуществлять", "данный", "является", "в целях", nominalization chains)? Answer false if no Russian text is present.',
      criteria: {
        true_description: 'Contains Russian bureaucratic phrasing or heavy noun chains.',
        false_description: 'Plain, natural Russian UI copy or English-only text.',
      },
    },
    blaming_errors: {
      type: 'noul',
      instructions: 'Do any error, validation, or empty-state messages scold or blame the user (e.g. "Oops!", "You entered invalid...", harsh imperatives) instead of calmly stating the fix?',
      criteria: {
        true_description: 'Blaming, cutesy, or unhelpful error/empty-state copy.',
        false_description: 'Calm, constructive recovery guidance or no error strings present.',
      },
    },
    vague_ctas: {
      type: 'noul',
      instructions: 'Are there vague, non-specific button or link labels (such as "Click here", "OK", "Submit", "Yes", "Proceed", or generic "Отправить" where a specific verb+noun is clearer)?',
      criteria: {
        true_description: 'Contains vague or ambiguous CTA labels.',
        false_description: 'Action labels clearly name the verb and target object.',
      },
    },
    unnatural_microcopy: {
      type: 'noul',
      instructions: 'Do the provided UI strings suffer from awkward phrasing, literal RU/EN calques, inconsistent terminology, or broken grammatical agreement/pluralization?',
      criteria: {
        true_description: 'Unnatural phrasing, calques, or broken agreement.',
        false_description: 'Idiomatic, consistent UI microcopy.',
      },
    },
    copy_clarity_score: {
      type: 'score',
      instructions: 'Rate overall scannability, conciseness, and human naturalness across the provided UI microcopy strings.',
      criteria: [
        '0: Confusing, verbose, or heavily robotic/bureaucratic.',
        '1: Noticeable jargon, filler, or awkward phrasing.',
        '2: Understandable but wordy or inconsistent.',
        '3: Clear, direct, and easy to scan.',
        '4: Crisp, natural, high-signal product microcopy.',
      ],
    },
  };
}

/**
 * Estimates input token count before calling POST /v1beta/decisions
 * so callers stay comfortably inside the 50,000 TPM Free Tier cap.
 */
export function estimateInputTokens({ texts = [], images = [], questions = {} }) {
  const textChars = texts.reduce((sum, t) => sum + (typeof t === 'string' ? t.length : 0), 0);
  const textTokens = Math.ceil(textChars / CHARS_PER_TEXT_TOKEN);

  let imageTokens = 0;
  for (const img of images) {
    const res = img.resolution || 'medium';
    const cost = IMAGE_TOKENS_BY_RESOLUTION[res];
    if (!cost) {
      throw new Error(`Unsupported image resolution "${res}". Expected low, medium, or high.`);
    }
    imageTokens += cost;
  }

  const questionChars = JSON.stringify(questions).length;
  const questionTokens = Math.ceil(questionChars / CHARS_PER_TEXT_TOKEN);
  const totalTokens = textTokens + imageTokens + questionTokens;

  return { textTokens, imageTokens, questionTokens, totalTokens };
}

/**
 * Evaluates raw Decision API `answers` against heuristic `thresholds`.
 * Cleanly accepts exact 0 and 1 on gemini-decision-2 `noul` probabilities
 * and spread-aware [0, 1] confidence on `score` answers.
 */
export function evaluateAnswers(mode, answers = {}, thresholds = THRESHOLDS) {
  const flags = [];
  let uncertainCount = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;

  const [uncLow, uncHigh] = thresholds.noulUncertainBand;

  for (const [key, ans] of Object.entries(answers)) {
    if (!ans || typeof ans !== 'object') {
      throw new Error(`Malformed answer object for question "${key}".`);
    }

    if (typeof ans.confidence === 'number' && Number.isFinite(ans.confidence)) {
      if (ans.confidence < 0 || ans.confidence > 1) {
        throw new Error(`Out-of-range confidence ${ans.confidence} for question "${key}".`);
      }
      confidenceSum += ans.confidence;
      confidenceCount += 1;
    }

    if (ans.type === 'noul') {
      const p = ans.noul;
      if (typeof p !== 'number' || !Number.isFinite(p) || p < 0 || p > 1) {
        throw new Error(`Out-of-range noul probability ${p} for question "${key}". Expected [0, 1].`);
      }
      const uncertain = p >= uncLow && p <= uncHigh;
      if (uncertain) uncertainCount += 1;

      const isDefectQuestion = mode === 'visual-audit' || mode === 'copy-lint';
      if (isDefectQuestion && p >= thresholds.noulFlagHigh) {
        const status = ADVISORY_NOUL_KEYS.has(key) ? 'warn' : 'flag';
        flags.push({ key, type: 'noul', status, probability: p, confidence: ans.confidence ?? null, uncertain });
      } else if (isDefectQuestion && uncertain) {
        flags.push({ key, type: 'noul', status: 'uncertain', probability: p, confidence: ans.confidence ?? null, uncertain: true });
      }
    } else if (ans.type === 'score') {
      const s = ans.score;
      if (typeof s !== 'number' || !Number.isFinite(s)) {
        throw new Error(`Invalid score ${s} for question "${key}".`);
      }
      const conf = ans.confidence;
      const uncertain = typeof conf === 'number' && conf < thresholds.minScoreConfidence;
      if (uncertain) uncertainCount += 1;

      if (s < thresholds.scoreWarnMin) {
        flags.push({ key, type: 'score', status: 'flag', score: s, confidence: conf ?? null, uncertain });
      } else if (s < thresholds.scorePassMin) {
        flags.push({ key, type: 'score', status: 'warn', score: s, confidence: conf ?? null, uncertain });
      } else if (uncertain) {
        flags.push({ key, type: 'score', status: 'uncertain', score: s, confidence: conf ?? null, uncertain: true });
      }
    } else if (ans.type === 'choice') {
      const conf = ans.confidence;
      const uncertain = typeof conf === 'number' && conf < thresholds.minChoiceConfidence;
      if (uncertain) uncertainCount += 1;

      if (key === 'dominant_visual_mood' && ans.choice === 'cluttered-unfocused') {
        flags.push({ key, type: 'choice', status: 'flag', choice: ans.choice, confidence: conf ?? null, uncertain });
      } else if (uncertain) {
        flags.push({ key, type: 'choice', status: 'uncertain', choice: ans.choice, confidence: conf ?? null, uncertain: true });
      }
    }
  }

  const flaggedCount = flags.filter((f) => f.status === 'flag').length;
  const warnCount = flags.filter((f) => f.status === 'warn').length;
  const overallStatus = flaggedCount > 0
    ? 'flag'
    : warnCount > 0
      ? 'warn'
      : uncertainCount > 0
        ? 'uncertain'
        : 'pass';

  return {
    rubricVersion: RUBRIC_VERSION,
    model: MODEL_ID,
    mode,
    overallStatus,
    flags,
    summary: {
      questionCount: Object.keys(answers).length,
      flaggedCount,
      warnCount,
      uncertainCount,
      avgConfidence: confidenceCount > 0 ? Number((confidenceSum / confidenceCount).toFixed(4)) : null,
    },
    rawAnswers: answers,
  };
}
