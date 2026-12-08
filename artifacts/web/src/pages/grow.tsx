import { useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, BookOpen, Check, ChevronRight, NotebookPen, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const memoryVerses = [
  {
    reference: '1 Timothy 4:12',
    text: 'Be thou an example of the believers, in word, in conversation, in charity, in spirit, in faith, in purity.',
  },
  {
    reference: 'Psalm 119:105',
    text: 'Thy word is a lamp unto my feet, and a light unto my path.',
  },
  {
    reference: 'Philippians 4:13',
    text: 'I can do all things through Christ which strengtheneth me.',
  },
];

export default function Grow() {
  const [verseIndex, setVerseIndex] = useState(0);
  const [showVerse, setShowVerse] = useState(false);
  const verse = memoryVerses[verseIndex];

  const nextVerse = () => {
    setVerseIndex((index) => (index + 1) % memoryVerses.length);
    setShowVerse(false);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 md:px-8 md:py-10">
      <header>
        <p className="text-sm font-semibold text-primary">Learn at your pace</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Grow / Academy</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Make room for Scripture, thoughtful study, and the next step in your walk.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/reading-plans" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader>
              <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BookOpen className="size-5" aria-hidden="true" />
              </span>
              <CardTitle>Sabbath School & reading plans</CardTitle>
              <CardDescription>Continue a quarterly lesson or explore a guided Bible plan.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-sm font-semibold text-primary">
              Open study guides <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/devotion" className="group">
          <Card className="h-full transition-colors group-hover:border-primary/40">
            <CardHeader>
              <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-secondary/15 text-secondary-foreground">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <CardTitle>Daily devotion</CardTitle>
              <CardDescription>Read, reflect, and save a takeaway to your private journal.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-sm font-semibold text-primary">
              Read today <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </CardContent>
          </Card>
        </Link>
      </div>

      <Card className="overflow-hidden rounded-3xl border-primary/15">
        <CardHeader className="bg-primary/5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Memory verse</p>
          <CardTitle>{verse.reference}</CardTitle>
          <CardDescription>Take a moment to learn a verse by heart.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <p className="min-h-16 font-serif text-lg leading-relaxed">
            {showVerse ? verse.text : 'Read the reference, recall the verse, then reveal it.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setShowVerse((visible) => !visible)}>
              {showVerse ? <Check /> : <ChevronRight />}
              {showVerse ? 'Hide verse' : 'Reveal verse'}
            </Button>
            <Button type="button" variant="ghost" onClick={nextVerse}>Next verse</Button>
            <Button asChild variant="ghost">
              <Link href="/journal"><NotebookPen /> Save a reflection</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
