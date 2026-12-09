/**
 * Settings page - account management, data export, deletion
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/useAuth.js';
import { exportData, deleteAccount } from '../features/account/api.js';
import { Toast } from '../components/ui/Toast.jsx';
import { LoadingSpinner } from '../components/ui/LoadingSpinner.jsx';
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx';
import { clsx } from 'clsx';

const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password too long')
    .refine(
      (val) => new TextEncoder().encode(val).length <= 72,
      'Password exceeds maximum byte length (72 bytes)'
    ),
  confirmNewPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmNewPassword, {
  message: 'Passwords do not match',
  path: ['confirmNewPassword'],
});

export function SettingsPage() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('account');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Delete account form
  const {
    handleSubmit: handleSubmitDelete,
    reset: resetDelete,
  } = useForm({
    resolver: zodResolver(deleteAccountSchema),
    mode: 'onBlur',
  });

  // Change password form
  const {
    register: registerPassword,
    handleSubmit: handleSubmitPassword,
    formState: { errors: passwordErrors },
    reset: resetPassword,
  } = useForm({
    resolver: zodResolver(passwordChangeSchema),
    mode: 'onBlur',
  });

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const data = await exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `todo-export-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      Toast.success('Data exported successfully');
    } catch (error) {
      Toast.error(error.message || 'Failed to export data');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteSubmit = async (data) => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteAccount(data.password);
      Toast.success('Account deletion scheduled. You have 7 days to cancel.');
      logout();
    } catch (error) {
      Toast.error(error.message || 'Failed to delete account');
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
      resetDelete();
    }
  };

  const handlePasswordSubmit = async () => {
    // TODO: Implement change password API
    Toast.info('Password change not yet implemented');
    resetPassword();
  };

  const confirmDelete = () => {
    setShowDeleteConfirm(true);
    setShowDeleteForm(false);
  };

  return (
    <div className="max-w-3xl mx-auto">
      <header className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Settings</h1>
      </header>

      {/* Tabs */}
      <div className="mb-6 border-b border-gray-200 dark:border-gray-700">
        <nav className="flex gap-8" aria-label="Settings tabs">
          {['account', 'security', 'data'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={clsx(
                'py-4 px-1 border-b-2 text-sm font-medium transition-colors',
                activeTab === tab
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-white'
              )}
              aria-current={activeTab === tab ? 'page' : undefined}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </nav>
      </div>

      {/* Account Tab */}
      {activeTab === 'account' && (
        <div className="space-y-6">
          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Profile</h2>
            <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                  <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-medium text-gray-900 dark:text-white">{user?.name || 'User'}</h3>
                  <p className="text-gray-500 dark:text-gray-400">{user?.email}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                    Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Unknown'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Danger Zone</h2>
            <div className="bg-white dark:bg-gray-800 rounded-lg border border-red-200 dark:border-red-800 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-red-600 dark:text-red-400 font-medium">Delete Account</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Permanently delete your account and all data. This action can be cancelled within 7 days.
                  </p>
                </div>
                <button
                  onClick={confirmDelete}
                  disabled={isDeleting}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isDeleting ? (
                    <span className="flex items-center gap-2">
                      <LoadingSpinner size="sm" />
                      Deleting...
                    </span>
                  ) : 'Delete Account'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Change Password</h2>
            <form onSubmit={handleSubmitPassword(handlePasswordSubmit)} className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 space-y-4" noValidate>
              <div>
                <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Current Password
                </label>
                <input
                  {...registerPassword('currentPassword')}
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  className={clsx(
                    'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white',
                    'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
                    passwordErrors.currentPassword ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                  )}
                  aria-invalid={passwordErrors.currentPassword ? 'true' : 'false'}
                />
                {passwordErrors.currentPassword && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                    {passwordErrors.currentPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  New Password
                </label>
                <input
                  {...registerPassword('newPassword')}
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  className={clsx(
                    'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white',
                    'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
                    passwordErrors.newPassword ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                  )}
                  aria-invalid={passwordErrors.newPassword ? 'true' : 'false'}
                />
                {passwordErrors.newPassword && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                    {passwordErrors.newPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="confirmNewPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  {...registerPassword('confirmNewPassword')}
                  id="confirmNewPassword"
                  type="password"
                  autoComplete="new-password"
                  className={clsx(
                    'w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white',
                    'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent',
                    passwordErrors.confirmNewPassword ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                  )}
                  aria-invalid={passwordErrors.confirmNewPassword ? 'true' : 'false'}
                />
                {passwordErrors.confirmNewPassword && (
                  <p className="mt-1 text-sm text-red-600 dark:text-red-400" role="alert">
                    {passwordErrors.confirmNewPassword.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
              >
                Update Password
              </button>
            </form>
          </section>

          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Sessions</h2>
            <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
              <p className="text-gray-500 dark:text-gray-400">Session management coming soon.</p>
            </div>
          </section>
        </div>
      )}

      {/* Data Tab */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Export Data</h2>
            <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-medium text-gray-900 dark:text-white">Download your data</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Export all your tasks, lists, and account information as a JSON file.
                  </p>
                </div>
                <button
                  onClick={handleExport}
                  disabled={isExporting}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 disabled:opacity-50"
                >
                  {isExporting ? (
                    <span className="flex items-center gap-2">
                      <LoadingSpinner size="sm" />
                      Exporting...
                    </span>
                  ) : (
                    'Export Data'
                  )}
                </button>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">Import Data</h2>
            <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
              <p className="text-gray-500 dark:text-gray-400">Data import coming soon.</p>
            </div>
          </section>
        </div>
      )}

      {/* Delete Account Confirmation Dialog */}
      {showDeleteConfirm && !showDeleteForm && (
        <ConfirmDialog
          title="Delete Account?"
          message="This will permanently delete your account and all your data. You have 7 days to cancel this action by logging in again. Are you sure?"
          onConfirm={() => setShowDeleteForm(true)}
          onCancel={() => setShowDeleteConfirm(false)}
          confirmText="Delete Account"
          cancelText="Cancel"
          confirmVariant="destructive"
        />
      )}

      {/* Actual delete form dialog */}
      {showDeleteForm && (
        <ConfirmDialog
          title="Confirm Account Deletion"
          message="Please enter your password to confirm you want to delete your account."
          onConfirm={() => handleSubmitDelete(handleDeleteSubmit)()}
          onCancel={() => { setShowDeleteForm(false); resetDelete(); }}
          confirmText="Delete Account"
          cancelText="Cancel"
          confirmVariant="destructive"
        />
      )}
    </div>
  );
}