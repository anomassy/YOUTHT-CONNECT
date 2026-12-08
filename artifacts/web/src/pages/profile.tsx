import { useRef, useState } from 'react';
import { isClerkEnabled, useAuth } from '@/context/AuthContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser } from '@clerk/react';
import { useRequestProfilePhotoUploadUrl, useUpdateMe } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { compressImageForUpload } from '@/lib/image-processing';
import { UserCircle2, LogOut, Camera, X, KeyRound } from 'lucide-react';

const profileSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  bio: z.string().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z.string().min(6, 'Use at least 6 characters.'),
  confirmPassword: z.string().min(1, 'Confirm your new password.'),
}).superRefine((values, context) => {
  if (values.newPassword !== values.confirmPassword) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['confirmPassword'],
      message: 'Passwords do not match.',
    });
  }
  if (new TextEncoder().encode(values.newPassword).length > 72) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['newPassword'],
      message: 'Password must be 72 bytes or fewer.',
    });
  }
});

type PasswordValues = z.infer<typeof passwordSchema>;

function PasswordChangeForm({
  onSubmit,
}: {
  onSubmit: (values: PasswordValues) => Promise<void>;
}) {
  const { toast } = useToast();
  const [requestError, setRequestError] = useState('');
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const submit = async (values: PasswordValues) => {
    setRequestError('');
    try {
      await onSubmit(values);
      form.reset();
      toast({ description: 'Your password has been changed.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not change your password.';
      setRequestError(message);
      toast({ title: 'Password not changed', description: message, variant: 'destructive' });
    }
  };

  return (
    <Card>
      <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="size-5 text-primary" aria-hidden="true" />
          Change password
        </CardTitle>
        <CardDescription>Use your current password to set a new one.</CardDescription>
      </CardHeader>
      <CardContent className="p-4 pt-2 sm:p-5 sm:pt-2">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-3">
            <FormField
              control={form.control}
              name="currentPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current password</FormLabel>
                  <FormControl><Input type="password" autoComplete="current-password" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="newPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New password</FormLabel>
                    <FormControl><Input type="password" autoComplete="new-password" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirm new password</FormLabel>
                    <FormControl><Input type="password" autoComplete="new-password" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            {requestError && <p role="alert" className="text-sm text-destructive">{requestError}</p>}
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? 'Updating...' : 'Update password'}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

function LocalPasswordChange() {
  const { getToken } = useAuth();

  const changePassword = async ({ currentPassword, newPassword }: PasswordValues) => {
    const token = await getToken();
    if (!token) throw new Error('Your session has expired. Sign in again.');

    const response = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message = typeof payload === 'object'
        && payload !== null
        && 'detail' in payload
        && typeof payload.detail === 'string'
        ? payload.detail
        : typeof payload === 'object'
          && payload !== null
          && 'error' in payload
          && typeof payload.error === 'string'
          ? payload.error
          : `Could not change password (HTTP ${response.status}).`;
      throw new Error(message);
    }
  };

  return <PasswordChangeForm onSubmit={changePassword} />;
}

function ClerkPasswordChange() {
  const { user: clerkUser } = useUser();

  const changePassword = async ({ currentPassword, newPassword }: PasswordValues) => {
    if (!clerkUser) throw new Error('Your account profile is not available. Try again.');
    await clerkUser.updatePassword({ currentPassword, newPassword });
  };

  return <PasswordChangeForm onSubmit={changePassword} />;
}

export default function Profile() {
  const { user, updateUser, logout } = useAuth();
  const { toast } = useToast();
  const updateMutation = useUpdateMe();
  const photoUploadMutation = useRequestProfilePhotoUploadUrl();
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
      bio: user?.bio || '',
    },
  });

  const onSubmit = (values: z.infer<typeof profileSchema>) => {
    updateMutation.mutate(
      { data: values },
      {
        onSuccess: (res) => {
          updateUser(res.user);
          toast({ description: 'Profile updated successfully.' });
        },
        onError: () => {
          toast({ title: 'Error', description: 'Failed to update profile.', variant: 'destructive' });
        }
      }
    );
  };

  const uploadPhoto = async (file: File) => {
    setPhotoError('');
    if (file.size > 25 * 1024 * 1024) {
      setPhotoError('Profile photos must be 25 MB or smaller before compression.');
      return;
    }
    try {
      const preparedFile = await compressImageForUpload(file);
      const upload = await photoUploadMutation.mutateAsync({
        data: {
          name: preparedFile.name,
          size: preparedFile.size,
          contentType: preparedFile.type,
        },
      });
      const response = await fetch(upload.uploadURL, {
        method: 'PUT',
        headers: { 'Content-Type': preparedFile.type },
        body: preparedFile,
      });
      if (!response.ok) throw new Error('Photo upload failed.');
      const result = await updateMutation.mutateAsync({ data: { avatarPath: upload.objectPath } });
      updateUser(result.user);
      toast({ description: 'Profile photo updated.' });
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Could not upload the photo.');
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const removePhoto = () => {
    updateMutation.mutate(
      { data: { avatarPath: '' } },
      {
        onSuccess: (result) => {
          updateUser(result.user);
          toast({ description: 'Profile photo removed.' });
        },
        onError: () => setPhotoError('Could not remove the profile photo.'),
      },
    );
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-3 sm:p-4 md:space-y-6 md:p-8">
      <div className="mb-5 flex items-center gap-3 sm:gap-4 md:mb-8">
        <div className="relative">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-primary sm:size-20">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={`${user.firstName}'s profile`} className="w-full h-full object-cover" />
            ) : (
              <UserCircle2 className="size-10 sm:size-12" />
            )}
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void uploadPhoto(file);
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label="Take or choose a profile photo"
            className="absolute -right-2 -bottom-2 rounded-full shadow"
            onClick={() => photoInputRef.current?.click()}
            disabled={photoUploadMutation.isPending || updateMutation.isPending}
          >
            <Camera className="w-4 h-4" />
          </Button>
        </div>
        <div className="min-w-0">
          <h1 className="break-words text-xl font-bold sm:text-2xl">{user?.firstName} {user?.lastName}</h1>
          <p className="break-all font-mono text-sm text-muted-foreground">@{user?.username}</p>
          <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
        </div>
      </div>
      <div className="-mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 md:-mt-4">
        <p className="text-xs text-muted-foreground">Optional profile photo · JPG, PNG, or WebP up to 10 MB</p>
        {user?.avatarUrl && (
          <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={removePhoto} disabled={updateMutation.isPending}>
            <X className="w-4 h-4 mr-1" /> Remove
          </Button>
        )}
      </div>
      {photoError && <p className="text-sm text-destructive">{photoError}</p>}

      <Card>
        <CardHeader className="p-4 pb-2 sm:p-5 sm:pb-2">
          <CardTitle>Personal Information</CardTitle>
          <CardDescription>Update your name and bio.</CardDescription>
        </CardHeader>
        <CardContent className="p-4 pt-2 sm:p-5 sm:pt-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>First Name</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Last Name</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="bio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bio (Optional)</FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="A short bio..." 
                        {...field} 
                        className="resize-none h-24"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="pt-2">
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {user && user.id > 0 && (
        isClerkEnabled ? <ClerkPasswordChange /> : <LocalPasswordChange />
      )}

      <div className="pt-2 sm:pt-4">
        <Button variant="destructive" onClick={logout} className="gap-2">
          <LogOut className="w-4 h-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
