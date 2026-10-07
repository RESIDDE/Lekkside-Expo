import { useState } from 'react';
import { format } from 'date-fns';
import { Pencil, Calendar, MapPin, AlignLeft, Users, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateEvent } from '@/hooks/useEvents';
import { useToast } from '@/hooks/use-toast';
import { Tables } from '@/integrations/supabase/types';

type Event = Tables<'events'>;

// datetime-local inputs hold local time with no zone, e.g. "2026-10-07T14:30".
const toDateTimeLocal = (iso: string | null) =>
  iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : '';

interface EditEventDialogProps {
  event: Event;
}

export function EditEventDialog({ event }: EditEventDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [venue, setVenue] = useState('');
  const [capacity, setCapacity] = useState('');
  const [description, setDescription] = useState('');

  const updateEvent = useUpdateEvent();
  const { toast } = useToast();

  // Load the event's current values each time the dialog opens, discarding unsaved edits.
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setName(event.name);
      setDate(toDateTimeLocal(event.date));
      setVenue(event.venue ?? '');
      setCapacity(event.capacity != null ? String(event.capacity) : '');
      setDescription(event.description ?? '');
    }
    setOpen(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast({
        title: 'Error',
        description: 'Event name is required',
        variant: 'destructive',
      });
      return;
    }

    // The input drops seconds, so keep the stored value when the date wasn't touched.
    const dateChanged = date !== toDateTimeLocal(event.date);

    try {
      await updateEvent.mutateAsync({
        id: event.id,
        name: name.trim(),
        date: dateChanged ? (date ? new Date(date).toISOString() : null) : event.date,
        venue: venue.trim() || null,
        capacity: capacity ? parseInt(capacity) : null,
        description: description.trim() || null,
      });

      toast({
        title: 'Event updated',
        description: 'Your changes have been saved.',
      });
      setOpen(false);
    } catch (error) {
      console.error('Error updating event:', error);
      toast({
        title: 'Error',
        description: 'Failed to update event. Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-11 px-6 rounded-2xl border-border/50 bg-white hover:bg-muted font-semibold text-muted-foreground gap-2 transition-all shadow-sm"
        >
          <Pencil className="w-4 h-4" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden border-none rounded-[2rem] shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="bg-gradient-to-br from-primary/5 to-transparent p-8 sm:p-10">
          <DialogHeader className="mb-6">
            <div className="flex items-center gap-3 text-primary mb-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">Event Details</span>
            </div>
            <DialogTitle className="text-3xl font-heading font-semibold tracking-tight">Edit Event</DialogTitle>
            <p className="text-muted-foreground font-medium text-sm mt-1">Update the name, date, venue or details of this event.</p>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2.5">
              <Label htmlFor="edit-name" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-2">
                Event Name *
              </Label>
              <Input
                id="edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-14 rounded-2xl bg-white/50 border-border/50 focus:border-primary/40 focus:ring-primary/10 transition-all text-base font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <Label htmlFor="edit-date" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-2">
                  <Calendar className="w-3 h-3 text-primary" /> Date & Time
                </Label>
                <Input
                  id="edit-date"
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-14 rounded-2xl bg-white/50 border-border/50 focus:border-primary/40 focus:ring-primary/10 transition-all font-medium"
                />
              </div>
              <div className="space-y-2.5">
                <Label htmlFor="edit-capacity" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-2">
                  <Users className="w-3 h-3 text-primary" /> Capacity
                </Label>
                <Input
                  id="edit-capacity"
                  type="number"
                  min={0}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="500"
                  className="h-14 rounded-2xl bg-white/50 border-border/50 focus:border-primary/40 focus:ring-primary/10 transition-all font-medium"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <Label htmlFor="edit-venue" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-2">
                <MapPin className="w-3 h-3 text-primary" /> Venue
              </Label>
              <Input
                id="edit-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Convention Center, Hall A"
                className="h-14 rounded-2xl bg-white/50 border-border/50 focus:border-primary/40 focus:ring-primary/10 transition-all font-medium"
              />
            </div>

            <div className="space-y-2.5">
              <Label htmlFor="edit-description" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground ml-1 flex items-center gap-2">
                <AlignLeft className="w-3 h-3 text-primary" /> Description
              </Label>
              <Textarea
                id="edit-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your vision for this event..."
                rows={3}
                className="rounded-2xl bg-white/50 border-border/50 focus:border-primary/40 focus:ring-primary/10 transition-all font-medium resize-none py-4"
              />
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                className="h-14 px-8 rounded-2xl font-semibold text-muted-foreground hover:bg-muted"
                disabled={updateEvent.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateEvent.isPending}
                className="h-14 px-10 rounded-2xl bg-primary text-primary-foreground font-semibold shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                {updateEvent.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
