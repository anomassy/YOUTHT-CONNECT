import { useListEvents, useCreateEvent, getListEventsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { CalendarDays, MapPin } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { useToast } from '@/hooks/use-toast';

function isValidDateInput(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const schema = z.object({
  title: z.string().trim().min(1, 'Required'),
  description: z.string().optional(),
  details: z.string().max(4000, 'Additional details must be 4,000 characters or fewer.').optional(),
  location: z.string().optional(),
  startDate: z.string()
    .min(1, 'Choose a start date.')
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date.')
    .refine(isValidDateInput, 'Choose a valid date.'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a valid time.').or(z.literal('')),
  multiDay: z.boolean(),
  endDate: z.string().refine((value) => !value || isValidDateInput(value), 'Choose a valid date.').optional(),
}).superRefine((values, context) => {
  if (values.multiDay && !values.endDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'Choose an end date.' });
  } else if (values.multiDay && values.endDate && values.endDate <= values.startDate) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'The end date must be after the start date.' });
  }
});

type EventFormValues = z.infer<typeof schema>;

function formatEventDates(startsAt: string, endsAt?: string | null) {
  return endsAt ? `${formatDate(startsAt)} – ${formatDate(endsAt)}` : formatDate(startsAt);
}

function formatEventTime(startsAt: string, timeUnspecified: boolean) {
  if (timeUnspecified) return 'Time not specified';
  return new Date(startsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function AdminEvents() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError, error } = useListEvents();
  const create = useCreateEvent();

  const form = useForm<EventFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      details: '',
      location: '',
      startDate: '',
      startTime: '',
      multiDay: false,
      endDate: '',
    },
  });
  const multiDay = form.watch('multiDay');
  const startDate = form.watch('startDate');

  const onSubmit = (values: EventFormValues) => {
    const startsAt = values.startTime
      ? new Date(`${values.startDate}T${values.startTime}`).toISOString()
      : `${values.startDate}T00:00:00`;
    const endsAt = values.multiDay ? `${values.endDate}T23:59:59` : null;

    create.mutate({
      data: {
        title: values.title,
        description: values.description?.trim() ?? '',
        details: values.details?.trim() ?? '',
        location: values.location?.trim() ?? '',
        startsAt,
        endsAt,
        timeUnspecified: !values.startTime,
      },
    }, {
      onSuccess: () => {
        form.reset();
        queryClient.invalidateQueries({ queryKey: getListEventsQueryKey() });
        toast({ description: 'Event created.' });
      },
      onError: (requestError) => toast({
        title: 'Could not create event',
        description: requestError instanceof Error ? requestError.message : 'Please try again.',
        variant: 'destructive',
      }),
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 md:px-8 md:py-10">
      <header>
        <p className="text-sm font-semibold text-primary">Content management</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Manage events</h1>
        <p className="mt-2 text-muted-foreground">Schedule a gathering and keep the community informed.</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Create an event</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <FormField control={form.control} name="title" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="startDate" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start date</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="startTime" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start time (optional)</FormLabel>
                      <FormControl><Input type="time" {...field} /></FormControl>
                      <p className="text-xs text-muted-foreground">Leave blank if the time is not set.</p>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </div>

              <FormField control={form.control} name="multiDay" render={({ field }) => (
                <FormItem className="flex items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        field.onChange(checked === true);
                        if (checked !== true) form.setValue('endDate', '');
                      }}
                    />
                  </FormControl>
                  <FormLabel className="cursor-pointer">This event spans multiple days</FormLabel>
                  <FormMessage />
                </FormItem>
              )} />

              {multiDay && (
                <FormField control={form.control} name="endDate" render={({ field }) => (
                  <FormItem className="max-w-sm">
                    <FormLabel>End date</FormLabel>
                    <FormControl><Input type="date" min={startDate || undefined} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              )}

              <FormField control={form.control} name="location" render={({ field }) => (
                <FormItem>
                  <FormLabel>Location</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl><Textarea {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="details" render={({ field }) => (
                <FormItem>
                  <FormLabel>Additional details (optional)</FormLabel>
                  <FormControl><Textarea {...field} placeholder="Registration, what to bring, contact information…" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Creating…' : 'Create event'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Scheduled events</h2>
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((item) => <Card key={item} className="h-24 animate-pulse bg-muted" />)}</div>
        ) : isError ? (
          <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : 'Could not load events.'}</p>
        ) : data?.events?.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.events.map((event) => (
              <Card key={event.id} className="rounded-2xl">
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <CalendarDays className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{event.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatEventDates(event.startsAt, event.endsAt)} · {formatEventTime(event.startsAt, event.timeUnspecified)}
                    </p>
                    {event.location && (
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin className="size-3.5" aria-hidden="true" /> {event.location}
                      </p>
                    )}
                    {event.description && <p className="mt-2 text-sm">{event.description}</p>}
                    {event.details && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{event.details}</p>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No events scheduled.</p>
        )}
      </div>
    </div>
  );
}
