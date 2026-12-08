import { useAuth } from '@/context/AuthContext';
import { useDevotionalStreak } from '@/hooks/use-streak';
import { useListDevotionals } from '@workspace/api-client-react';
import type { Devotional } from '@workspace/api-client-react';
import { useEffect, useState } from 'react';
import { formatDate } from '@/lib/format';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BookOpen, CheckCircle2, Flame, Headphones, NotebookPen, Pause, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { createJournalEntry, saveJournalEntry } from '@/lib/journal';

export default function Devotion() {
  const { user } = useAuth();
  const { streak, updateStreak, canUseGracePass, useGracePass, storageError } = useDevotionalStreak(user?.id);
  const { data, isLoading } = useListDevotionals();
  const [selectedDevotional, setSelectedDevotional] = useState<Devotional | null>(null);
  const [reflection, setReflection] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showScripture, setShowScripture] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!selectedDevotional || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsSpeaking(false);
      return;
    }
    return () => window.speechSynthesis.cancel();
  }, [selectedDevotional]);

  const handleRead = () => {
    updateStreak();
    setSelectedDevotional(null);
    setReflection('');
    setShowScripture(false);
    setIsSpeaking(false);
  };

  const handleSaveReflection = () => {
    if (!user?.id || !selectedDevotional || !reflection.trim()) return;
    try {
      saveJournalEntry(user.id, createJournalEntry(
        'reflection',
        selectedDevotional.title,
        reflection,
        selectedDevotional.scriptureRef,
      ));
      setReflection('');
      toast({ description: 'Reflection saved to your private Journal / My Walk.' });
    } catch (error) {
      toast({
        title: 'Could not save your reflection',
        description: error instanceof Error ? error.message : 'Check device storage and try again.',
        variant: 'destructive',
      });
    }
  };

  const toggleNarration = () => {
    if (!selectedDevotional || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const narration = new SpeechSynthesisUtterance([
      selectedDevotional.title,
      selectedDevotional.scriptureRef,
      selectedDevotional.scriptureText,
      selectedDevotional.body,
    ].join('. '));
    narration.onend = () => setIsSpeaking(false);
    narration.onerror = () => {
      setIsSpeaking(false);
      toast({ title: 'Narration could not start', description: 'Try again or check your device audio settings.', variant: 'destructive' });
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(narration);
    setIsSpeaking(true);
  };

  if (isLoading) {
    return (
      <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-4">
        <div className="h-32 bg-muted animate-pulse rounded-xl" />
        <div className="h-64 bg-muted animate-pulse rounded-xl" />
      </div>
    );
  }

  const devotionals = data?.devotionals || [];

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      
      <div className="flex items-center justify-between bg-card border rounded-2xl p-6 shadow-sm">
        <div>
          <h1 className="text-2xl md:text-3xl font-serif text-primary mb-2">Daily Devotions</h1>
          <p className="text-muted-foreground">Find peace and purpose in His word.</p>
        </div>
        <div className="flex flex-col items-center text-secondary bg-secondary/10 px-6 py-3 rounded-xl border border-secondary/20">
          <Flame className="w-8 h-8 mb-1" />
          <span className="text-2xl font-bold leading-none">{streak}</span>
          <span className="text-xs uppercase tracking-wider font-bold mt-1">Day Streak</span>
        </div>
      </div>
        {canUseGracePass && (
          <div className="flex flex-col gap-3 rounded-xl border border-secondary/30 bg-secondary/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-secondary-foreground" aria-hidden="true" />
              <p className="text-sm">Missed one day? Use this week&apos;s grace pass to protect your reading streak.</p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0"
              onClick={() => {
                if (useGracePass()) toast({ description: 'Your weekly grace pass protected your streak.' });
              }}
            >
              Use weekly grace pass
            </Button>
          </div>
        )}
        {storageError && <p role="alert" className="text-sm text-destructive">{storageError}</p>}

      <div className="grid gap-4 md:gap-6">
        {devotionals.map((devotional) => (
          <Card 
            key={devotional.id} 
            className="cursor-pointer hover-elevate transition-all border-border hover:border-primary/30"
            onClick={() => setSelectedDevotional(devotional)}
          >
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {formatDate(devotional.publishDate)}
                </span>
                <span className="text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-full flex items-center gap-1">
                  <BookOpen className="w-3 h-3" /> Reading
                </span>
              </div>
              <CardTitle className="text-xl md:text-2xl font-serif">{devotional.title}</CardTitle>
              <CardDescription className="text-secondary font-medium text-base">{devotional.scriptureRef}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground line-clamp-2 md:line-clamp-3">
                {devotional.body}
              </p>
            </CardContent>
          </Card>
        ))}

        {devotionals.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            No devotionals available yet.
          </div>
        )}
      </div>

      <Dialog
        open={!!selectedDevotional}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedDevotional(null);
            setReflection('');
            setShowScripture(false);
            setIsSpeaking(false);
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedDevotional && (
            <div className="space-y-6 py-4">
              <DialogHeader>
                <div className="mb-4">
                  <span className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    {formatDate(selectedDevotional.publishDate)}
                  </span>
                </div>
                <DialogTitle className="text-3xl font-serif text-primary leading-tight">
                  {selectedDevotional.title}
                </DialogTitle>
                <DialogDescription className="pt-2">
                  <button
                    type="button"
                    className="text-left text-lg font-medium text-secondary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-expanded={showScripture}
                    onClick={() => setShowScripture((visible) => !visible)}
                  >
                    {selectedDevotional.scriptureRef} <span className="text-xs">· {showScripture ? 'Hide passage' : 'Preview passage'}</span>
                  </button>
                </DialogDescription>
              </DialogHeader>
              
              {showScripture && (
                <div className="bg-muted/30 p-6 rounded-xl border-l-4 border-secondary italic text-lg text-foreground/80 font-serif">
                  “{selectedDevotional.scriptureText}”
                </div>
              )}

              <div className="prose dark:prose-invert prose-p:leading-relaxed text-foreground/90">
                {selectedDevotional.body.split('\n').map((paragraph, i) => (
                  <p key={i} className="mb-4">{paragraph}</p>
                ))}
              </div>

              <div className="space-y-3 border-t pt-5">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={toggleNarration} disabled={!('speechSynthesis' in window)}>
                    {isSpeaking ? <Pause /> : <Headphones />}
                    {isSpeaking ? 'Stop narration' : 'Read aloud'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowScripture((visible) => !visible)}>
                    <BookOpen /> {showScripture ? 'Hide passage' : 'Preview passage'}
                  </Button>
                </div>
                <label className="block space-y-2 text-sm font-medium">
                  Your reflection
                  <Textarea
                    value={reflection}
                    onChange={(event) => setReflection(event.target.value)}
                    maxLength={5000}
                    placeholder="What stood out to you today?"
                    className="min-h-24 resize-y"
                  />
                </label>
                <div className="flex flex-col-reverse justify-between gap-2 sm:flex-row">
                  <Button type="button" variant="outline" disabled={!reflection.trim()} onClick={handleSaveReflection}>
                    <NotebookPen /> Save reflection to Journal
                  </Button>
                <Button size="lg" onClick={handleRead} className="gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  Mark as Read
                </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
