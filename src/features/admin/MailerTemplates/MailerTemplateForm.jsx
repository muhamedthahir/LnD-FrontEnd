import './mailer-editor.css';
import { FieldRow, FieldGroup, Panel, ActionButton } from "../../../design/Primitives";
import { useMemo } from 'react';
import ThemedSelect from '../../../components/ThemedSelect/ThemedSelect';
import { TEMPLATE_TYPES, TEMPLATE_FORMATS } from "../../../pages/admin/MailerTemplates/mailerTemplateConstants.js";
function MailerTemplateForm({
  formData,
  errors,
  handleChange,
  onSubmit,
  onCancel,
  submitLabel,
  disableUniqueId,
  isSubmitting = false
}) {
  const typeOptions = useMemo(() => TEMPLATE_TYPES.map(t => ({
    value: t.value,
    label: t.label
  })), []);
  const formatOptions = useMemo(() => TEMPLATE_FORMATS.map(f => ({
    value: f.value,
    label: f.label
  })), []);
  return <form className="mailer-editor" onSubmit={onSubmit}>
      <h3>Template details</h3>
      <FieldRow className="form-row">
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-unique_id"}>Unique ID *</label>
          <input type="text" name="unique_id" id="mailer-unique_id" value={formData.unique_id} onChange={handleChange} className={errors.unique_id ? 'error' : ''} placeholder="e.g., COURSE_INVITE" disabled={disableUniqueId} />
          <small className="form-hint">Use UPPERCASE_WITH_UNDERSCORES</small>
          {errors.unique_id && <span className="error-text">{errors.unique_id}</span>}
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-name"}>Name *</label>
          <input type="text" name="name" id="mailer-name" value={formData.name} onChange={handleChange} className={errors.name ? 'error' : ''} placeholder="Course Invitation Email" />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </FieldGroup>
      </FieldRow>

      <FieldRow className="form-row">
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-type"}>Type *</label>
          <ThemedSelect id="mailer-type" name="type" value={formData.type} onChange={handleChange} className={`mailer-form-select${errors.type ? ' error' : ''}`} options={typeOptions} />
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-category"}>Category</label>
          <input type="text" name="category" id="mailer-category" value={formData.category} onChange={handleChange} placeholder="e.g., course_invite, welcome" />
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-priority"}>Priority</label>
          <input type="number" name="priority" id="mailer-priority" value={formData.priority} onChange={handleChange} placeholder="0" />
        </FieldGroup>
      </FieldRow>

      <FieldGroup className="form-group">
        <label htmlFor={"mailer-description"}>Description</label>
        <textarea name="description" id="mailer-description" value={formData.description} onChange={handleChange} rows={2} placeholder="Brief description of when this template is used" />
      </FieldGroup>

      <h3>Message content</h3>
      <FieldRow className="form-row">
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-subject"}>Subject *</label>
          <input type="text" name="subject" id="mailer-subject" value={formData.subject} onChange={handleChange} className={errors.subject ? 'error' : ''} placeholder="You're invited to {{courseName}}!" />
          {errors.subject && <span className="error-text">{errors.subject}</span>}
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-preview_text"}>Preview Text</label>
          <input type="text" name="preview_text" id="mailer-preview_text" value={formData.preview_text} onChange={handleChange} placeholder="Shows in inbox preview" />
        </FieldGroup>
      </FieldRow>

      <div className="mailer-message-editor">
        <div className="mailer-editor-variables">
          <FieldGroup className="form-group">
            <label htmlFor={"mailer-variables"}>Variables (comma-separated)</label>
            <input type="text" name="variables" id="mailer-variables" value={formData.variables} onChange={handleChange} placeholder="userName, courseName, courseLink, expiryDate" />
            <small className="form-hint">Use these in templates as {'{{variableName}}'}</small>
          </FieldGroup>
        </div>
        <div className="mailer-editor-body">
          <FieldGroup className="form-group">
            <label htmlFor={"mailer-html_template"}>HTML Template {formData.template_format !== 'text' && '*'}</label>
            <textarea name="html_template" id="mailer-html_template" value={formData.html_template} onChange={handleChange} rows={8} className={`code-textarea ${errors.html_template ? 'error' : ''}`} placeholder="<html><body>Hello {{userName}}, ...</body></html>" />
            {errors.html_template && <span className="error-text">{errors.html_template}</span>}
          </FieldGroup>

          <FieldGroup className="form-group">
            <label htmlFor={"mailer-text_template"}>Plain Text Template</label>
            <textarea name="text_template" id="mailer-text_template" value={formData.text_template} onChange={handleChange} rows={4} className="code-textarea" placeholder="Hello {{userName}}, ..." />
          </FieldGroup>
        </div>
      </div>

      <h3>Format and status</h3>
      <FieldRow className="form-row">
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-template_format"}>Template Format</label>
          <ThemedSelect id="mailer-template_format" name="template_format" value={formData.template_format} onChange={handleChange} className="mailer-form-select" options={formatOptions} />
        </FieldGroup>
        <FieldGroup className="form-group">
          <label className="checkbox-label">
            <input type="checkbox" name="has_dynamic_variables" id="mailer-has_dynamic_variables" checked={formData.has_dynamic_variables} onChange={handleChange} />
            Has Dynamic Variables
          </label>
        </FieldGroup>
        <FieldGroup className="form-group">
          <label className="checkbox-label">
            <input type="checkbox" name="is_active" id="mailer-is_active" checked={formData.is_active} onChange={handleChange} />
            Active
          </label>
        </FieldGroup>
      </FieldRow>

      <FieldGroup className="form-group">
        <label htmlFor={"mailer-tags"}>Tags (comma-separated)</label>
        <input type="text" name="tags" id="mailer-tags" value={formData.tags} onChange={handleChange} placeholder="welcome, onboarding, course" />
      </FieldGroup>

      <Panel className="form-section-title">Sender Defaults (Optional)</Panel>
      <FieldRow className="form-row">
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-default_sender_name"}>Sender Name</label>
          <input type="text" name="default_sender_name" id="mailer-default_sender_name" value={formData.default_sender_name} onChange={handleChange} placeholder="CampusZen" />
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-default_sender_email"}>Sender Email</label>
          <input type="email" name="default_sender_email" id="mailer-default_sender_email" value={formData.default_sender_email} onChange={handleChange} placeholder="noreply@example.com" />
        </FieldGroup>
        <FieldGroup className="form-group">
          <label htmlFor={"mailer-default_reply_to"}>Reply-To</label>
          <input type="email" name="default_reply_to" id="mailer-default_reply_to" value={formData.default_reply_to} onChange={handleChange} placeholder="support@example.com" />
        </FieldGroup>
      </FieldRow>

      <div className="form-actions mailer-form-actions">
        <ActionButton variant="primary" type="submit" className="btn-primary" disabled={isSubmitting}>
          {submitLabel}
        </ActionButton>
        <ActionButton variant="secondary" type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </ActionButton>
      </div>
    </form>;
}
export default MailerTemplateForm;
