'use client';

import { useState, useEffect } from 'react';
import { jobs as jobsApi } from '@/lib/api';
import toast from 'react-hot-toast';

interface FormField {
  name: string;
  label: string;
  type: string;
  required: boolean;
  placeholder?: string;
  selector?: string;
  options?: Array<{ value: string; label: string }>;
}

interface UnknownFieldsModalProps {
  isOpen: boolean;
  onClose: () => void;
  applicationId: string;
  fields: FormField[];
  fieldValues: Record<string, string>;
  onFieldsUpdated: () => void;
}

export default function UnknownFieldsModal({
  isOpen,
  onClose,
  applicationId,
  fields,
  fieldValues,
  onFieldsUpdated,
}: UnknownFieldsModalProps) {
  const [localValues, setLocalValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Find fields that need user input
  const unknownFields = fields.filter((field) => {
    const value = fieldValues[field.name] || fieldValues[field.selector as string] || '';
    return !value || value === '__NEEDS_USER_INPUT__';
  });

  useEffect(() => {
    // Initialize local values from existing field values
    const initial: Record<string, string> = {};
    unknownFields.forEach((field) => {
      initial[field.name] = '';
    });
    setLocalValues(initial);
  }, [fields, fieldValues]);

  const handleSave = async () => {
    // Filter out empty values
    const updates: Record<string, string> = {};
    Object.entries(localValues).forEach(([key, value]) => {
      if (value && value.trim() !== '') {
        updates[key] = value.trim();
      }
    });

    if (Object.keys(updates).length === 0) {
      toast.error('Please fill in at least one field');
      return;
    }

    setSaving(true);
    try {
      await jobsApi.updateDraftFieldValues(applicationId, updates);
      toast.success('Answers saved! They will be used for future applications too.');
      onFieldsUpdated();
      onClose();
    } catch (error) {
      console.error('Failed to save field values:', error);
      toast.error('Failed to save answers');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || unknownFields.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-white">Complete Your Application</h2>
            <p className="text-slate-400 text-sm mt-1">
              We need a few more details to complete this application. Your answers will be saved for future use.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition p-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          {unknownFields.map((field) => (
            <div key={field.name} className="space-y-1">
              <label className="block text-sm font-medium text-slate-300">
                {field.label}
                {field.required && <span className="text-red-400 ml-1">*</span>}
              </label>
              {field.type === 'textarea' ? (
                <textarea
                  value={localValues[field.name] || ''}
                  onChange={(e) => setLocalValues({ ...localValues, [field.name]: e.target.value })}
                  placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent resize-none"
                  rows={4}
                />
              ) : field.type === 'select' && field.options ? (
                <select
                  value={localValues[field.name] || ''}
                  onChange={(e) => setLocalValues({ ...localValues, [field.name]: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                >
                  <option value="">Select an option</option>
                  {field.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type === 'email' ? 'email' : field.type === 'tel' ? 'tel' : 'text'}
                  value={localValues[field.name] || ''}
                  onChange={(e) => setLocalValues({ ...localValues, [field.name]: e.target.value })}
                  placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
                />
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-300 hover:text-white transition"
          >
            Skip for now
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center gap-2"
          >
            {saving && <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
            Save & Continue
          </button>
        </div>
      </div>
    </div>
  );
}

