-- ═══════════════════════════════════════════════════════════════
-- eKagajSetu API — Migration 0013: foreign-key index coverage.
--
-- SQLite does NOT auto-index foreign-key columns: every ON DELETE
-- cascade / SET NULL and every parent-row delete had to scan the
-- child table linearly. This migration adds a plain lookup index
-- on every FK column that was not already covered by an explicit
-- index or a UNIQUE constraint (the exact gap reported by
-- `bun run audit:db` §3 "FK index coverage").
--
-- Pure performance hardening: no schema shape, constraint or data
-- change — safe to re-run (IF NOT EXISTS everywhere).
-- ═══════════════════════════════════════════════════════════════

/* users referenced by audit/actor columns */
CREATE INDEX IF NOT EXISTS idx_document_versions_created_by
  ON document_versions(created_by);
CREATE INDEX IF NOT EXISTS idx_system_settings_updated_by
  ON system_settings(updated_by);
CREATE INDEX IF NOT EXISTS idx_otp_codes_user_id
  ON otp_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user_id
  ON login_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_granted_by
  ON user_permissions(granted_by);
CREATE INDEX IF NOT EXISTS idx_user_module_restrictions_restricted_by
  ON user_module_restrictions(restricted_by);
CREATE INDEX IF NOT EXISTS idx_cms_media_uploaded_by
  ON cms_media(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_document_template_versions_approved_by
  ON document_template_versions(approved_by);
CREATE INDEX IF NOT EXISTS idx_document_template_versions_reviewed_by
  ON document_template_versions(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_document_files_created_by
  ON document_files(created_by);
CREATE INDEX IF NOT EXISTS idx_shareholder_history_recorded_by
  ON shareholder_history(recorded_by);
CREATE INDEX IF NOT EXISTS idx_director_history_recorded_by
  ON director_history(recorded_by);

/* government process tracking (phase 5) */
CREATE INDEX IF NOT EXISTS idx_government_processes_responsible_user_id
  ON government_processes(responsible_user_id);
CREATE INDEX IF NOT EXISTS idx_government_processes_service_id
  ON government_processes(service_id);
CREATE INDEX IF NOT EXISTS idx_process_milestones_completed_by
  ON process_milestones(completed_by);
CREATE INDEX IF NOT EXISTS idx_process_notes_user_id
  ON process_notes(user_id);
CREATE INDEX IF NOT EXISTS idx_process_notes_milestone_id
  ON process_notes(milestone_id);
CREATE INDEX IF NOT EXISTS idx_process_attachments_uploaded_by
  ON process_attachments(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_process_attachments_milestone_id
  ON process_attachments(milestone_id);
CREATE INDEX IF NOT EXISTS idx_process_events_user_id
  ON process_events(user_id);
CREATE INDEX IF NOT EXISTS idx_process_events_milestone_id
  ON process_events(milestone_id);

/* compliance rules & tasks (phase 5) */
CREATE INDEX IF NOT EXISTS idx_compliance_rules_created_by
  ON compliance_rules(created_by);
CREATE INDEX IF NOT EXISTS idx_compliance_tasks_completed_by
  ON compliance_tasks(completed_by);
CREATE INDEX IF NOT EXISTS idx_reminders_process_id
  ON reminders(process_id);
CREATE INDEX IF NOT EXISTS idx_reminders_task_id
  ON reminders(task_id);
CREATE INDEX IF NOT EXISTS idx_reminders_company_id
  ON reminders(company_id);

/* billing (phase 6) */
CREATE INDEX IF NOT EXISTS idx_coupons_created_by
  ON coupons(created_by);
CREATE INDEX IF NOT EXISTS idx_pricing_items_service_id
  ON pricing_items(service_id);
CREATE INDEX IF NOT EXISTS idx_refunds_processed_by
  ON refunds(processed_by);
CREATE INDEX IF NOT EXISTS idx_refunds_requested_by
  ON refunds(requested_by);
CREATE INDEX IF NOT EXISTS idx_refunds_invoice_id
  ON refunds(invoice_id);
CREATE INDEX IF NOT EXISTS idx_subscription_events_invoice_id
  ON subscription_events(invoice_id);

/* ops (phase 7) */
CREATE INDEX IF NOT EXISTS idx_notification_templates_updated_by
  ON notification_templates(updated_by);
