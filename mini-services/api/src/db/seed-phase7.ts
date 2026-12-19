/* ═══════════════════════════════════════════════════════════════
   Phase 7 seed — notification templates (Nepali + English) and
   default system settings for the admin Settings module.
   Idempotent: INSERT OR IGNORE on stable primary keys.
   ═══════════════════════════════════════════════════════════════ */

import type { D1Database } from '../types';

interface TemplateSeed {
  code: string;
  channel: 'in_app' | 'email' | 'sms';
  category: string;
  title_en: string;
  title_ne: string;
  body_en: string;
  body_ne: string;
  variables: string[];
}

const TEMPLATES: TemplateSeed[] = [
  {
    code: 'payment.success', channel: 'in_app', category: 'payment',
    title_en: 'Payment received', title_ne: 'भुक्तानी प्राप्त भयो',
    body_en: 'Hello {{name}}, your payment of Rs {{amount}} was successful. Receipt {{receipt}} is ready to download.',
    body_ne: 'नमस्ते {{name}}, तपाईंको रु {{amount}} भुक्तानी सफल भयो। रसिद {{receipt}} डाउनलोड गर्न तयार छ।',
    variables: ['name', 'amount', 'receipt']
  },
  {
    code: 'payment.failed', channel: 'in_app', category: 'payment',
    title_en: 'Payment failed', title_ne: 'भुक्तानी असफल भयो',
    body_en: 'Hello {{name}}, your payment of Rs {{amount}} via {{gateway}} failed. No money was deducted — you can retry from Billing.',
    body_ne: 'नमस्ते {{name}}, {{gateway}} मार्फत रु {{amount}} भुक्तानी असफल भयो। रकम कट्टा भएको छैन — बिलिङबाट पुनः प्रयास गर्नुहोस्।',
    variables: ['name', 'amount', 'gateway']
  },
  {
    code: 'payment.refunded', channel: 'in_app', category: 'payment',
    title_en: 'Refund processed', title_ne: 'रकम फिर्ता भयो',
    body_en: 'Hello {{name}}, a refund of Rs {{amount}} for {{ref}} has been processed to your original payment method.',
    body_ne: 'नमस्ते {{name}}, {{ref}} को रु {{amount}} रकम तपाईंको मूल भुक्तानी माध्यममा फिर्ता गरियो।',
    variables: ['name', 'amount', 'ref']
  },
  {
    code: 'subscription.activated', channel: 'in_app', category: 'payment',
    title_en: 'Subscription active', title_ne: 'सदस्यता सक्रिय भयो',
    body_en: 'Welcome {{name}}! Your {{plan}} plan is active until {{end_date}}.',
    body_ne: 'स्वागतम् {{name}}! तपाईंको {{plan}} योजना {{end_date}} सम्म सक्रिय छ।',
    variables: ['name', 'plan', 'end_date']
  },
  {
    code: 'subscription.renewed', channel: 'in_app', category: 'payment',
    title_en: 'Subscription renewed', title_ne: 'सदस्यता नवीकरण भयो',
    body_en: 'Hello {{name}}, your {{plan}} plan is renewed until {{end_date}}.',
    body_ne: 'नमस्ते {{name}}, तपाईंको {{plan}} योजना {{end_date}} सम्म नवीकरण भयो।',
    variables: ['name', 'plan', 'end_date']
  },
  {
    code: 'subscription.cancelled', channel: 'in_app', category: 'payment',
    title_en: 'Subscription cancelled', title_ne: 'सदस्यता रद्द भयो',
    body_en: 'Hello {{name}}, your {{plan}} subscription was cancelled. It stays active until {{end_date}}.',
    body_ne: 'नमस्ते {{name}}, तपाईंको {{plan}} सदस्यता रद्द गरियो। यो {{end_date}} सम्म सक्रिय रहन्छ।',
    variables: ['name', 'plan', 'end_date']
  },
  {
    code: 'process.deadline_approaching', channel: 'in_app', category: 'process',
    title_en: 'Process deadline approaching', title_ne: 'प्रक्रियाको म्याद नजिकै',
    body_en: 'Hello {{name}}, "{{process}}" is due on {{due_date}}. Check your dashboard for the next milestone.',
    body_ne: 'नमस्ते {{name}}, "{{process}}" {{due_date}} भित्र सम्पन्न गर्नुपर्नेछ। अर्को चरण ड्यासबोर्डमा हेर्नुहोस्।',
    variables: ['name', 'process', 'due_date']
  },
  {
    code: 'process.milestone_completed', channel: 'in_app', category: 'process',
    title_en: 'Milestone completed', title_ne: 'चरण सम्पन्न भयो',
    body_en: 'Hello {{name}}, milestone "{{milestone}}" of "{{process}}" is complete.',
    body_ne: 'नमस्ते {{name}}, "{{process}}" को "{{milestone}}" चरण सम्पन्न भयो।',
    variables: ['name', 'process', 'milestone']
  },
  {
    code: 'compliance.due_soon', channel: 'in_app', category: 'compliance',
    title_en: 'Compliance deadline approaching', title_ne: 'अनुपालन म्याद नजिकै',
    body_en: 'Hello {{name}}, "{{task}}" is due on {{due_date}}. Generate the required documents from eKagajSetu.',
    body_ne: 'नमस्ते {{name}}, "{{task}}" {{due_date}} भित्र पेश गर्नुपर्नेछ। कागज सेतुबाट आवश्यक कागजात तयार गर्नुहोस्।',
    variables: ['name', 'task', 'due_date']
  },
  {
    code: 'compliance.overdue', channel: 'in_app', category: 'compliance',
    title_en: 'Compliance overdue', title_ne: 'अनुपालन म्याद नाघ्यो',
    body_en: 'Hello {{name}}, "{{task}}" was due on {{due_date}} and is now overdue.',
    body_ne: 'नमस्ते {{name}}, "{{task}}" {{due_date}} मा म्याद सकिएको थियो र अहिले ढिलो भइसकेको छ।',
    variables: ['name', 'task', 'due_date']
  },
  {
    code: 'account.suspended', channel: 'in_app', category: 'account',
    title_en: 'Account suspended', title_ne: 'खाता निलम्बित भयो',
    body_en: 'Hello {{name}}, your account has been suspended. Reason: {{reason}}. Contact support for details.',
    body_ne: 'नमस्ते {{name}}, तपाईंको खाता निलम्बित गरिएको छ। कारण: {{reason}}। विस्तृत जानकारी सहयोग केन्द्रमा सम्पर्क गर्नुहोस्।',
    variables: ['name', 'reason']
  },
  {
    code: 'account.restored', channel: 'in_app', category: 'account',
    title_en: 'Account restored', title_ne: 'खाता पुनः सक्रिय भयो',
    body_en: 'Hello {{name}}, your account is active again. Welcome back!',
    body_ne: 'नमस्ते {{name}}, तपाईंको खाता पुनः सक्रिय भयो। फेरि स्वागतम्!',
    variables: ['name']
  },
  {
    code: 'account.welcome', channel: 'in_app', category: 'account',
    title_en: 'Welcome to eKagajSetu', title_ne: 'कागज सेतुमा स्वागतम्',
    body_en: 'Hello {{name}}, welcome to eKagajSetu — every government paper, one platform.',
    body_ne: 'नमस्ते {{name}}, कागज सेतुमा स्वागतम् — हरेक सरकारी कागजात, एउटै मञ्च।',
    variables: ['name']
  },
  {
    code: 'ticket.replied', channel: 'in_app', category: 'account',
    title_en: 'Support replied to your ticket', title_ne: 'तपाईंको टिकटको उत्तर आयो',
    body_en: 'Hello {{name}}, support replied to ticket {{ticket_no}}: "{{excerpt}}"',
    body_ne: 'नमस्ते {{name}}, टिकट {{ticket_no}} मा सहयोग टोलीले उत्तर दिएको छ: "{{excerpt}}"',
    variables: ['name', 'ticket_no', 'excerpt']
  },
  {
    code: 'ticket.status_changed', channel: 'in_app', category: 'account',
    title_en: 'Ticket {{ticket_no}} is now {{status}}', title_ne: 'टिकट {{ticket_no}} अहिले {{status}} छ',
    body_en: 'Hello {{name}}, your ticket {{ticket_no}} status changed to {{status}}.',
    body_ne: 'नमस्ते {{name}}, तपाईंको टिकट {{ticket_no}} को स्थिति {{status}} भयो।',
    variables: ['name', 'ticket_no', 'status']
  }
];

interface SettingSeed {
  key: string;
  value: unknown;
  type: string;
  description: string;
}

const SETTINGS: SettingSeed[] = [
  /* General */
  { key: 'site.maintenance_mode', value: false, type: 'boolean', description: 'Show maintenance banner on the public portal' },
  { key: 'site.default_locale', value: 'en', type: 'string', description: 'Default interface language (en | ne)' },
  /* Language */
  { key: 'language.enabled', value: ['en', 'ne'], type: 'json', description: 'Enabled interface languages' },
  /* Email */
  { key: 'notify.email_provider', value: 'log', type: 'string', description: 'none | log | smtp' },
  { key: 'notify.smtp_host', value: '', type: 'string', description: 'SMTP host (when provider=smtp)' },
  { key: 'notify.smtp_port', value: 587, type: 'number', description: 'SMTP port' },
  { key: 'notify.smtp_user', value: '', type: 'string', description: 'SMTP username' },
  { key: 'notify.from_email', value: 'no-reply@ekagajsetu.np', type: 'string', description: 'From address for outbound email' },
  /* SMS */
  { key: 'notify.sms_provider', value: 'log', type: 'string', description: 'none | log | sparrow' },
  { key: 'notify.sparrow_token', value: '', type: 'string', description: 'Sparrow SMS API token (when provider=sparrow)' },
  { key: 'notify.sparrow_from', value: 'eKagajSetu', type: 'string', description: 'Sparrow SMS sender identity' },
  /* Security */
  { key: 'security.session_ttl_hours', value: 168, type: 'number', description: 'Session lifetime in hours' },
  { key: 'security.max_sessions_per_user', value: 10, type: 'number', description: 'Concurrent sessions per user' },
  { key: 'security.login_lockout_minutes', value: 15, type: 'number', description: 'Lockout after repeated login failures' },
  { key: 'security.password_min_length', value: 8, type: 'number', description: 'Minimum password length' },
  /* Documents */
  { key: 'documents.default_page', value: 'A4', type: 'string', description: 'Default document page size' },
  { key: 'documents.default_language', value: 'ne', type: 'string', description: 'Default generated document language' },
  { key: 'documents.numbering_scope', value: 'user', type: 'string', description: 'Default document numbering scope (user|company|service|global)' },
  /* Notifications */
  { key: 'notify.due_reminder_window_days', value: 7, type: 'number', description: 'Days ahead for compliance/process reminders' }
];

export async function runPhase7Seed(db: D1Database): Promise<{ templates: number; settings: number }> {
  let templates = 0;
  for (const t of TEMPLATES) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO notification_templates
           (code, channel, category, title_en, title_ne, body_en, body_ne, variables_json, is_active, created_at)
         VALUES (?,?,?,?,?,?,?,?,1,datetime('now'))`
      )
      .bind(t.code, t.channel, t.category, t.title_en, t.title_ne, t.body_en, t.body_ne, JSON.stringify(t.variables))
      .run();
    templates += res.meta.changes ?? 0;
  }

  let settings = 0;
  for (const s of SETTINGS) {
    const res = await db
      .prepare(
        `INSERT OR IGNORE INTO system_settings (key, value_json, type, description, updated_at)
         VALUES (?,?,?,?,datetime('now'))`
      )
      .bind(s.key, JSON.stringify(s.value), s.type, s.description)
      .run();
    settings += res.meta.changes ?? 0;
  }

  return { templates, settings };
}
