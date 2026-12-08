import { Link } from 'wouter';
import { Music, BookOpen, Calendar, Settings, User, NotebookPen, Sparkles } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { InstallAppCard } from '@/components/install-app';

export default function More() {
  const links = [
    { href: '/grow', label: 'Grow / Academy', icon: Sparkles, color: 'text-amber-500', desc: 'Bible plans, study guides, and spiritual growth' },
    { href: '/events', label: 'Events', icon: Calendar, color: 'text-blue-500', desc: 'Gatherings, RSVPs, and event details' },
    { href: '/journal', label: 'Journal / My Walk', icon: NotebookPen, color: 'text-emerald-500', desc: 'A private space for reflections and prayers' },
    { href: '/music', label: 'Music', icon: Music, color: 'text-purple-500', desc: 'Listen to worship and hymns' },
    { href: '/reading-plans', label: 'Sabbath School Lessons', icon: BookOpen, color: 'text-orange-500', desc: 'Seventh-day Adventist quarterly study' },
    { href: '/profile', label: 'My Profile', icon: User, color: 'text-green-500', desc: 'Manage your account' },
    { href: '/settings', label: 'Settings', icon: Settings, color: 'text-slate-500', desc: 'Personalize your app' },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-4 md:space-y-6 md:p-8">
      <h1 className="mb-4 text-2xl font-serif text-primary md:mb-6 md:text-3xl">More</h1>
      <InstallAppCard />
      
      <div className="grid gap-3 sm:grid-cols-2 md:gap-4">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="hover-elevate cursor-pointer hover:border-primary/30 transition-all group">
              <CardContent className="flex items-center gap-3 p-4 md:gap-4 md:p-6">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted shadow-sm transition-colors group-hover:bg-background md:size-12">
                  <link.icon className={`w-6 h-6 ${link.color}`} />
                </div>
                <div>
                  <h3 className="text-base font-semibold md:text-lg">{link.label}</h3>
                  <p className="text-sm text-muted-foreground">{link.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
