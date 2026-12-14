import { useState, useRef, useEffect, type CSSProperties } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useAppContext } from '@/context/AppContext';
import { 
  useListMyQuestions, 
  useSubmitQuestion,
  getListMyQuestionsQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, Camera, CheckSquare, Copy, FileText, Flag, Forward, Heart, ImagePlus, Info, LockKeyhole, MessageCircle, MessageSquareQuote, Mic, Palette, Paperclip, Pin, Reply, Search, Send, Square, Star, Trash2, User as UserIcon, UserCircle, Users, X } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { compressImageForUpload } from '@/lib/image-processing';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

type ChatBackground = {
  type: 'preset' | 'color' | 'image';
  value: string;
};

const CHAT_BACKGROUND_STORAGE_KEY = 'yc_chat_background';
const MAX_BACKGROUND_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_STORED_BACKGROUND_LENGTH = 2_000_000;
const MAX_CHAT_ATTACHMENT_SIZE = 25 * 1024 * 1024;
const MAX_CHAT_ATTACHMENTS = 5;
const CHAT_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'audio/aac',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/webm',
  'audio/x-wav',
]);

const CHAT_BACKGROUND_PRESETS = [
  { id: 'sand', label: 'Sand', background: 'linear-gradient(135deg, #f8f3eb, #e8dfd3)' },
  { id: 'ocean', label: 'Ocean', background: 'linear-gradient(135deg, #dbeafe, #cffafe)' },
  { id: 'forest', label: 'Forest', background: 'linear-gradient(135deg, #dcfce7, #d1fae5)' },
  { id: 'sunset', label: 'Sunset', background: 'linear-gradient(135deg, #ffedd5, #fce7f3)' },
  { id: 'lavender', label: 'Lavender', background: 'linear-gradient(135deg, #ede9fe, #fae8ff)' },
  { id: 'midnight', label: 'Midnight', background: 'linear-gradient(135deg, #1e293b, #0f172a)' },
] as const;
const QUESTION_TOPICS = [
  'Faith & Doubt',
  'Relationships',
  'School / Career',
  'Mental Wellbeing',
  'Bible Study',
  'Other',
] as const;

const DEFAULT_CHAT_BACKGROUND: ChatBackground = { type: 'preset', value: 'sand' };

type QuestionFollowUp = {
  id: number;
  userId: number;
  content: string;
  createdAt: string;
};

function formatMessageDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
}

function readChatBackground(): ChatBackground {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CHAT_BACKGROUND_STORAGE_KEY) || 'null');
    if (typeof saved !== 'object' || saved === null || !('type' in saved) || !('value' in saved)) {
      return DEFAULT_CHAT_BACKGROUND;
    }

    const background = saved as ChatBackground;
    if (background.type === 'preset' && CHAT_BACKGROUND_PRESETS.some(({ id }) => id === background.value)) {
      return background;
    }
    if (background.type === 'color' && /^#[\da-f]{6}$/i.test(background.value)) {
      return background;
    }
    if (
      background.type === 'image' &&
      background.value.length <= MAX_STORED_BACKGROUND_LENGTH &&
      /^data:image\/(?:jpeg|png|webp);base64,/i.test(background.value)
    ) {
      return background;
    }
  } catch (error) {
    console.warn('Could not read the saved chat background.', error);
  }
  return DEFAULT_CHAT_BACKGROUND;
}

function getChatBackgroundStyle(background: ChatBackground): CSSProperties {
  if (background.type === 'color') {
    return { backgroundColor: background.value };
  }
  if (background.type === 'image') {
    return {
      backgroundColor: '#1e293b',
      backgroundImage: `linear-gradient(rgba(15, 23, 42, 0.2), rgba(15, 23, 42, 0.2)), url("${background.value}")`,
      backgroundPosition: 'center',
      backgroundSize: 'cover',
    };
  }
  return {
    background: CHAT_BACKGROUND_PRESETS.find(({ id }) => id === background.value)?.background
      ?? CHAT_BACKGROUND_PRESETS[0].background,
  };
}

export default function Community() {
  const { user, token, getToken } = useAuth();
  const { anonAlias } = useAppContext();
  const [chatBackground, setChatBackground] = useState<ChatBackground>(readChatBackground);
  const [activeTab, setActiveTab] = useState('friends');
  const [directUserId, setDirectUserId] = useState<number | null>(null);
  const [directSearch, setDirectSearch] = useState('');
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [usersError, setUsersError] = useState('');
  const selectedMember = users.find((member) => member.id === directUserId);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadUsers = async () => {
      try {
        const freshToken = await getToken();
        if (!freshToken) throw new Error('Your session has expired. Sign in again.');
        const response = await fetch('/api/chat/conversations', {
          headers: { Authorization: `Bearer ${freshToken}` },
        });
        const result = await response.json().catch(() => ({
          detail: response.status === 404
            ? 'The messaging service is not available.'
            : 'Could not load members for direct messages.',
        }));
        if (!response.ok) {
          throw new Error(result.detail || 'Could not load members for direct messages.');
        }
        if (active) {
          setUsers(result.users as ChatUser[]);
          setUsersError('');
        }
      } catch (error) {
        if (active) {
          setUsersError(error instanceof Error ? error.message : 'Could not load members.');
        }
      }
    };
    void loadUsers();
    const intervalId = activeTab === 'direct'
      ? window.setInterval(() => void loadUsers(), 10000)
      : undefined;
    return () => {
      active = false;
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [activeTab, getToken, token]);

  const filteredUsers = users.filter((member) =>
    member.username
      .toLowerCase()
      .includes(directSearch.trim().toLowerCase()),
  );
  
  return (
    <div className="mx-auto flex h-[100dvh] max-w-6xl flex-col px-0 pt-safe md:h-screen md:p-6">
      <header className="flex flex-shrink-0 items-center gap-3 px-4 py-4 md:px-0">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <MessageCircle className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
          <p className="text-sm text-muted-foreground">Connect with your community</p>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <div className="flex-shrink-0 px-3 md:px-0">
          <TabsList className="grid h-auto w-full grid-cols-4 rounded-2xl bg-muted/70 p-1">
            <TabsTrigger value="friends" className="gap-2 rounded-xl py-2">
              <UserIcon className="size-4" />               <span>Group chat</span>
            </TabsTrigger>
            <TabsTrigger value="direct" className="gap-2 rounded-xl py-2">
              <Users className="size-4" /> <span>Direct</span>
            </TabsTrigger>
            <TabsTrigger value="anonymous" className="gap-2 rounded-xl py-2">
              <UserCircle className="size-4" /> <span>Anonymous</span>
            </TabsTrigger>
            <TabsTrigger value="pastor" className="gap-2 rounded-xl py-2">
              <MessageSquareQuote className="size-4" /> <span>Ask Pastor</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="relative mt-3 min-h-0 flex-1">
          <TabsContent value="friends" className="absolute inset-0 mt-0 data-[state=active]:flex flex-col">
            <ChatRoom room="friends" title="Group chat" displayName={user?.firstName || 'Friend'} userId={user?.id || 0} users={users} background={chatBackground} onBackgroundChange={setChatBackground} />
          </TabsContent>
          <TabsContent value="direct" className="absolute inset-0 mt-0 data-[state=active]:flex flex-col">
            <div className="grid min-h-0 flex-1 grid-rows-1 overflow-hidden border-y bg-card md:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] md:rounded-2xl md:border">
              <aside className={cn(
                'flex min-h-0 flex-col border-r',
                directUserId !== null && 'hidden md:flex',
              )}>
                <div className="space-y-3 border-b p-4">
                  <div>
                    <h2 className="font-semibold">Direct messages</h2>
                    <p className="text-xs text-muted-foreground">Your conversations</p>
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                      value={directSearch}
                      onChange={(event) => setDirectSearch(event.target.value)}
                      placeholder="Search people"
                      aria-label="Search direct messages"
                      className="h-10 rounded-xl bg-muted/50 pl-9"
                    />
                  </div>
                  {usersError && <p role="alert" className="text-xs text-destructive">{usersError}</p>}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  {filteredUsers.length ? filteredUsers.map((member) => {
                    const active = directUserId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setDirectUserId(member.id)}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-center gap-3 border-b px-4 py-3 text-left transition-colors hover:bg-muted/60',
                          active && 'bg-muted',
                        )}
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                          {member.username[0]?.toUpperCase() ?? '?'}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium">@{member.username}</span>
                            {member.lastMessage && (
                              <time className="shrink-0 text-[10px] text-muted-foreground">
                                {new Date(member.lastMessage.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                              </time>
                            )}
                          </span>
                          <span className="mt-1 block truncate text-xs text-muted-foreground">
                            {member.lastMessage?.content ?? `@${member.username}`}
                          </span>
                        </span>
                      </button>
                    );
                  }) : (
                    <p className="p-5 text-center text-sm text-muted-foreground">
                      {users.length ? 'No people match your search.' : 'No other members are available yet.'}
                    </p>
                  )}
                </div>
              </aside>
              <section className={cn(
                'flex min-h-0 min-w-0 flex-col',
                directUserId === null && 'hidden md:flex',
              )}>
                {directUserId !== null ? (
                  <ChatRoom
                    key={`dm-${directUserId}`}
                    room="direct"
                    title={selectedMember ? `@${selectedMember.username}` : 'Direct message'}
                    otherUserId={directUserId}
                    displayName={user?.firstName || 'Friend'}
                    userId={user?.id || 0}
                    users={users}
                    background={chatBackground}
                    onBackgroundChange={setChatBackground}
                    onBack={() => setDirectUserId(null)}
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
                    <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <MessageCircle className="size-6" aria-hidden="true" />
                    </span>
                    <p className="font-medium">Choose a conversation</p>
                    <p className="max-w-xs text-sm text-muted-foreground">Select a member to start or continue a private conversation.</p>
                  </div>
                )}
              </section>
            </div>
          </TabsContent>
          <TabsContent value="anonymous" className="absolute inset-0 mt-0 data-[state=active]:flex flex-col">
            <ChatRoom room="anonymous" title="Anonymous chat" displayName={anonAlias} userId={user?.id || 0} users={users} background={chatBackground} onBackgroundChange={setChatBackground} />
          </TabsContent>
          <TabsContent value="pastor" className="absolute inset-0 mt-0 data-[state=active]:flex flex-col">
            <AskPastor />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

type ChatUser = {
  id: number;
  username: string;
  lastMessage: {
    userId: number;
    displayName: string;
    content: string;
    createdAt: string;
  } | null;
};
type ChatMessage = {
  id: number;
  room: string;
  userId: number;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  content: string;
  attachments: ChatAttachment[];
  replyToId: number | null;
  replyTo: { displayName: string; username: string | null; content: string } | null;
  createdAt: string;
  isStarred: boolean;
  isPinned: boolean;
  isPinnedByMe: boolean;
};
type ChatAttachment = {
  id: number;
  fileName: string;
  contentType: string;
  fileSize: number;
  url: string;
};

function ChatRoom({
  room,
  title,
  otherUserId,
  displayName,
  userId,
  users,
  background,
  onBackgroundChange,
  onBack,
}: {
  room: 'friends' | 'anonymous' | 'direct';
  title: string;
  otherUserId?: number;
  displayName: string;
  userId: number;
  users: ChatUser[];
  background: ChatBackground;
  onBackgroundChange: (background: ChatBackground) => void;
  onBack?: () => void;
}) {
  const { token, getToken } = useAuth();
  const { toast } = useToast();
  const [message, setMessage] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [forwardMessages, setForwardMessages] = useState<ChatMessage[]>([]);
  const [forwardToUserId, setForwardToUserId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(null);
  const [actionsMessageId, setActionsMessageId] = useState<number | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<number[]>([]);
  const [loadError, setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isProcessingAttachments, setIsProcessingAttachments] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<number, string>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const conversationPath = room === 'direct' ? `/api/chat/dm/${otherUserId}` : `/api/chat/${room}`;
  const attachmentKey = Array.from(
    new Set(messages.flatMap((item) => item.attachments.map((attachment) => attachment.id))),
  ).join(',');
  const getSenderLabel = (username: string | null, actualName: string) => {
    if (room === 'friends') return username ? `@${username}` : '@member';
    if (room === 'anonymous') return actualName;
    return '';
  };

  const saveBackground = (nextBackground: ChatBackground) => {
    try {
      localStorage.setItem(CHAT_BACKGROUND_STORAGE_KEY, JSON.stringify(nextBackground));
    } catch (error) {
      console.error('Could not save the chat background.', error);
      toast({
        title: 'Could not save this background',
        description: 'Your browser storage may be full. Try a smaller image or another background.',
        variant: 'destructive',
      });
    }
    onBackgroundChange(nextBackground);
  };

  const handleBackgroundImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast({
        title: 'Unsupported image',
        description: 'Choose a JPEG, PNG, or WebP image.',
        variant: 'destructive',
      });
      input.value = '';
      return;
    }
    if (file.size > MAX_BACKGROUND_IMAGE_SIZE) {
      toast({
        title: 'Image is too large',
        description: 'Choose an image smaller than 8 MB.',
        variant: 'destructive',
      });
      input.value = '';
      return;
    }

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not process this image.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL('image/jpeg', 0.78);
      if (image.length > MAX_STORED_BACKGROUND_LENGTH) {
        throw new Error('This image could not be compressed enough. Choose a simpler image.');
      }
      saveBackground({ type: 'image', value: image });
    } catch (error) {
      toast({
        title: 'Could not use this image',
        description: error instanceof Error ? error.message : 'Choose another image and try again.',
        variant: 'destructive',
      });
    } finally {
      bitmap?.close();
      input.value = '';
    }
  };

  useEffect(() => {
    let active = true;
    const objectUrls: string[] = [];
    setAttachmentUrls({});
    if (!attachmentKey) return () => {};

    const loadAttachmentUrls = async () => {
      try {
        const freshToken = await getToken();
        if (!freshToken) throw new Error('Your session has expired. Sign in again.');
        const ids = attachmentKey.split(',').map(Number);
        const results = await Promise.allSettled(ids.map(async (id) => {
          const response = await fetch(`/api/chat/attachments/${id}`, {
            headers: { Authorization: `Bearer ${freshToken}` },
          });
          if (!response.ok) throw new Error(`Could not load attachment ${id}.`);
          const url = URL.createObjectURL(await response.blob());
          objectUrls.push(url);
          return [id, url] as const;
        }));
        const loaded = results.flatMap((result) =>
          result.status === 'fulfilled' ? [result.value] : [],
        );
        if (!active) {
          objectUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        setAttachmentUrls(Object.fromEntries(loaded));
        if (results.some((result) => result.status === 'rejected')) {
          throw new Error('Some attachments could not be loaded.');
        }
      } catch (error) {
        if (active) {
          toast({
            title: 'Could not load attachments',
            description: error instanceof Error ? error.message : 'Please try again.',
            variant: 'destructive',
          });
        }
      }
    };
    void loadAttachmentUrls();

    return () => {
      active = false;
      objectUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [attachmentKey, getToken, toast, token]);

  useEffect(() => () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const addFiles = async (files: File[]) => {
    const validFiles: File[] = [];
    files.forEach((file) => {
      const contentType = file.type.split(';', 1)[0].trim().toLowerCase();
      if (!CHAT_ATTACHMENT_TYPES.has(contentType)) {
        toast({
          title: 'Unsupported attachment',
          description: `${file.name} is not a supported file type.`,
          variant: 'destructive',
        });
      } else if (file.size === 0 || file.size > MAX_CHAT_ATTACHMENT_SIZE) {
        toast({
          title: 'Attachment size is not supported',
          description: 'Choose a non-empty file of 25 MB or smaller.',
          variant: 'destructive',
        });
      } else {
        validFiles.push(file);
      }
    });

    const availableSlots = Math.max(0, MAX_CHAT_ATTACHMENTS - selectedFiles.length);
    if (validFiles.length > availableSlots) {
      toast({
        title: 'Too many attachments',
        description: `Attach no more than ${MAX_CHAT_ATTACHMENTS} files per message.`,
        variant: 'destructive',
      });
    }
    const chosenFiles = validFiles.slice(0, availableSlots);
    if (!chosenFiles.length) return;
    setIsProcessingAttachments(true);
    try {
      const preparedFiles = await Promise.all(chosenFiles.map((file) => (
        file.type.startsWith('image/') ? compressImageForUpload(file) : Promise.resolve(file)
      )));
      setSelectedFiles((current) => [...current, ...preparedFiles].slice(0, MAX_CHAT_ATTACHMENTS));
      if (chosenFiles.some((file) => file.type.startsWith('image/'))) {
        toast({ description: 'Photos are resized for faster sharing and stripped of embedded location metadata.' });
      }
    } catch (error) {
      toast({
        title: 'Could not prepare attachment',
        description: error instanceof Error ? error.message : 'Please choose another file.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessingAttachments(false);
    }
  };

  const uploadChatAttachment = async (file: File) => {
    const freshToken = await getToken();
    if (!freshToken) throw new Error('Your session has expired. Sign in again.');
    const formData = new FormData();
    formData.append('file', file);
    const response = await fetch('/api/chat/attachments', {
      method: 'POST',
      headers: { Authorization: `Bearer ${freshToken}` },
      body: formData,
    });
    const result = await response.json().catch(() => ({
      detail: 'Could not upload this attachment.',
    }));
    if (!response.ok) throw new Error(result.detail || 'Could not upload this attachment.');
    return (result.attachment as ChatAttachment).id;
  };

  const deletePendingAttachment = async (attachmentId: number) => {
    const freshToken = await getToken();
    if (!freshToken) throw new Error('Your session has expired. Sign in again.');
    const response = await fetch(`/api/chat/attachments/${attachmentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${freshToken}` },
    });
    if (!response.ok) throw new Error(`Could not clean up attachment ${attachmentId}.`);
  };

  const startVoiceRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('Audio recording is not supported by this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecording(false);
        const mimeType = recorder.mimeType || chunks[0]?.type || 'audio/webm';
        const extension = mimeType.startsWith('audio/mp4') ? 'm4a'
          : mimeType.startsWith('audio/mpeg') ? 'mp3'
            : mimeType.startsWith('audio/wav') ? 'wav'
              : 'webm';
        addFiles([new File(chunks, `voice-message.${extension}`, { type: mimeType })]);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (error) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      mediaRecorderRef.current = null;
      setIsRecording(false);
      toast({
        title: 'Could not start recording',
        description: error instanceof Error ? error.message : 'Allow microphone access and try again.',
        variant: 'destructive',
      });
    }
  };

  const stopVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  useEffect(() => {
    if (!token || (room === 'direct' && !otherUserId)) return;
    let active = true;
    const loadMessages = async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('Your session has expired. Sign in again.');
        const response = await fetch(conversationPath, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const result = await response.json().catch(() => ({
          detail: response.status === 404
            ? 'The messaging service is not available.'
            : 'Could not load messages.',
        }));
        if (!response.ok) throw new Error(result.detail || 'Could not load messages.');
        if (active) {
          setMessages(result.messages as ChatMessage[]);
          setLoadError('');
          setIsLoading(false);
        }
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Could not load messages.');
          setIsLoading(false);
        }
      }
    };
    setIsLoading(true);
    void loadMessages();
    const intervalId = window.setInterval(loadMessages, 5000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [conversationPath, getToken, otherUserId, room, token]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length]);

  const sendMessage = async (
    content: string,
    replyToId: number | null = null,
    targetUserId = otherUserId,
    attachmentIds: number[] = [],
  ) => {
    const token = await getToken();
    if (!token) throw new Error('Your session has expired. Sign in again.');
    if (room === 'direct' && !targetUserId) {
      throw new Error('Choose a member before sending a direct message.');
    }
    const path = room === 'direct' ? `/api/chat/dm/${targetUserId}` : `/api/chat/${room}`;
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ content, displayName, replyToId, attachments: attachmentIds }),
    });
    const result = await response.json().catch(() => ({
      detail: response.status === 404
        ? 'The messaging service is not available.'
        : 'Could not send message.',
    }));
    if (!response.ok) {
      throw new Error(result.detail || result.error || 'Could not send message.');
    }
    const sentMessage = result.message as ChatMessage;
    if (room !== 'direct' || targetUserId === otherUserId) {
      setMessages((current) => current.some((item) => item.id === sentMessage.id)
        ? current
        : [...current, sentMessage]);
    }
    return sentMessage;
  };

  const requestMessageAction = async (
    messageId: number,
    action: string,
    method: 'POST' | 'DELETE' = 'POST',
    body?: Record<string, unknown>,
  ) => {
    const token = await getToken();
    if (!token) throw new Error('Your session has expired. Sign in again.');
    const response = await fetch(`/api/chat/messages/${messageId}/${action}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = response.status === 204
      ? null
      : await response.json().catch(() => ({
          detail: 'Could not update this message.',
        }));
    if (!response.ok) throw new Error(result?.detail || 'Could not update this message.');
    return result;
  };

  const toggleStar = async (msg: ChatMessage) => {
    try {
      const result = await requestMessageAction(msg.id, 'star', 'POST', { starred: !msg.isStarred });
      setMessages((current) => current.map((item) => item.id === msg.id
        ? { ...item, isStarred: result.isStarred }
        : item));
      toast({ description: result.isStarred ? 'Message saved to your stars.' : 'Message removed from your stars.' });
    } catch (error) {
      toast({
        title: 'Could not update starred message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const pinMessage = async (msg: ChatMessage, visibility: 'me' | 'everyone') => {
    try {
      await requestMessageAction(msg.id, 'pin', 'POST', { visibility });
      setMessages((current) => current.map((item) => item.id === msg.id
        ? { ...item, isPinned: true, isPinnedByMe: true }
        : item));
      toast({ description: visibility === 'everyone' ? 'Pinned for everyone in this conversation.' : 'Pinned just for you.' });
    } catch (error) {
      toast({
        title: 'Could not pin message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const unpinMessage = async (msg: ChatMessage) => {
    try {
      await requestMessageAction(msg.id, 'pin', 'DELETE');
      setMessages((current) => current.map((item) => item.id === msg.id
        ? { ...item, isPinnedByMe: false, isPinned: item.isPinned && !item.isPinnedByMe }
        : item));
      toast({ description: 'Your pin was removed.' });
    } catch (error) {
      toast({
        title: 'Could not unpin message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const reportMessage = async (msg: ChatMessage) => {
    const reason = window.prompt('Tell the moderators why you are reporting this message.');
    if (!reason?.trim()) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/chat/messages/${msg.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const result = await response.json().catch(() => ({
        detail: 'Could not report this message.',
      }));
      if (!response.ok) throw new Error(result.detail || 'Could not send this report.');
      toast({ description: 'Your report was sent to the moderators for review.' });
    } catch (error) {
      toast({
        title: 'Could not report message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const deleteMessages = async (messageIds: number[]) => {
    const ownedIds = messageIds.filter((id) => messages.some((item) => item.id === id && item.userId === userId));
    if (!ownedIds.length) {
      toast({ title: 'No selected messages can be deleted', description: 'You can only delete messages you sent.' });
      return;
    }
    if (!window.confirm(`Delete ${ownedIds.length} message${ownedIds.length === 1 ? '' : 's'}?`)) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Your session has expired. Sign in again.');
      for (const id of ownedIds) {
        const response = await fetch(`/api/chat/messages/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          const result = await response.json().catch(() => ({
            detail: 'Could not delete this message.',
          }));
          throw new Error(result.detail || 'Could not delete a selected message.');
        }
      }
      setMessages((current) => current.filter((item) => !ownedIds.includes(item.id)));
      setSelectedMessageIds([]);
      setSelectionMode(false);
      setSelectedMessageId(null);
      toast({ description: `${ownedIds.length} message${ownedIds.length === 1 ? '' : 's'} deleted.` });
    } catch (error) {
      toast({
        title: 'Could not delete selected messages',
        description: error instanceof Error ? error.message : 'Some messages may not have been deleted.',
        variant: 'destructive',
      });
    }
  };

  const toggleMultiSelection = (msg: ChatMessage) => {
    setSelectedMessageIds((current) => current.includes(msg.id)
      ? current.filter((id) => id !== msg.id)
      : [...current, msg.id]);
  };

  const startForwarding = (selected: ChatMessage[]) => {
    setForwardMessages(selected);
    setForwardToUserId(null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() && selectedFiles.length === 0) return;
    setIsSending(true);
    const uploadedAttachmentIds: number[] = [];
    try {
      for (const file of selectedFiles) {
        uploadedAttachmentIds.push(await uploadChatAttachment(file));
      }
      await sendMessage(message.trim(), replyTo?.id ?? null, otherUserId, uploadedAttachmentIds);
      setMessage('');
      setSelectedFiles([]);
      setReplyTo(null);
    } catch (error) {
      for (const attachmentId of uploadedAttachmentIds) {
        try {
          await deletePendingAttachment(attachmentId);
        } catch (cleanupError) {
          console.error('Could not clean up an unlinked chat attachment.', cleanupError);
        }
      }
      toast({
        title: 'Could not send message',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Card className="flex h-full flex-1 flex-col overflow-hidden rounded-none border-x-0 bg-card shadow-none md:rounded-2xl md:border-x md:shadow-sm">
      <div className="flex flex-shrink-0 items-center gap-3 border-b px-4 py-3">
        {onBack && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 shrink-0 md:hidden"
            aria-label="Back to conversations"
            onClick={onBack}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
        )}
        <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
          {room === 'anonymous' ? <UserCircle className="size-5" aria-hidden="true" /> : <Users className="size-5" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground">{room === 'direct' ? 'One-to-one conversation' : 'Community conversation'}</p>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Customize chat background" title="Customize chat background">
              <Palette className="size-4" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Chat appearance</h3>
              <p className="text-xs text-muted-foreground">Choose a theme or personalize your background.</p>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium">Themes</p>
              <div role="radiogroup" aria-label="Chat background themes" className="grid grid-cols-3 gap-2">
                {CHAT_BACKGROUND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={background.type === 'preset' && background.value === preset.id}
                    onClick={() => saveBackground({ type: 'preset', value: preset.id })}
                    className={cn(
                      'h-12 rounded-lg border p-1 text-[11px] font-medium shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      background.type === 'preset' && background.value === preset.id && 'ring-2 ring-primary ring-offset-2',
                    )}
                    style={{ background: preset.background }}
                  >
                    <span className={preset.id === 'midnight' ? 'text-white' : 'text-slate-800'}>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="chat-background-color" className="text-sm font-medium">Custom solid color</label>
              <input
                id="chat-background-color"
                type="color"
                aria-label="Choose a custom chat background color"
                value={background.type === 'color' ? background.value : '#efeae2'}
                onChange={(event) => saveBackground({ type: 'color', value: event.target.value })}
                className="h-9 w-12 cursor-pointer rounded border bg-background p-1"
              />
            </div>
            <div className="space-y-2">
              <input
                ref={backgroundInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose a personal chat background image"
                onChange={(event) => void handleBackgroundImage(event)}
                className="sr-only"
              />
              <Button type="button" variant="outline" className="w-full" onClick={() => backgroundInputRef.current?.click()}>
                <ImagePlus className="size-4" aria-hidden="true" />
                Choose personal image
              </Button>
              {background.type === 'image' && (
                <p className="text-center text-xs text-muted-foreground">Personal background selected</p>
              )}
              <p className="text-center text-[11px] text-muted-foreground">Images are resized and saved only in this browser.</p>
            </div>
          </PopoverContent>
        </Popover>
        <span className="hidden items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground sm:inline-flex">
          <LockKeyhole className="size-3.5" aria-hidden="true" /> Signed-in member
        </span>
      </div>
      <div className={cn(
        'flex-1 space-y-4 overflow-y-auto p-4',
      )} style={getChatBackgroundStyle(background)} ref={scrollRef} aria-live="polite">
        {isLoading && messages.length === 0 ? (
          <div className="flex justify-center p-4 text-muted-foreground"><div className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Loading messages" /></div>
        ) : loadError && messages.length === 0 ? (
          <p role="alert" className="text-center py-8 text-sm text-destructive">{loadError}</p>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
            <span className="flex size-12 items-center justify-center rounded-full bg-background text-primary shadow-sm">
              <MessageCircle className="size-5" aria-hidden="true" />
            </span>
            <p className="font-medium text-foreground">A new conversation</p>
            <p className="text-sm">Send a message to get things started.</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.userId === userId;
            const senderLabel = getSenderLabel(msg.username, msg.displayName);
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex max-w-[88%] flex-col rounded-2xl transition-colors sm:max-w-[75%]",
                  isMe ? "mr-auto items-start" : "ml-auto items-end",
                  (selectionMode ? selectedMessageIds.includes(msg.id) : selectedMessageId === msg.id) && "ring-2 ring-primary/60 ring-offset-2 ring-offset-background",
                )}
                onTouchStart={(event) => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
                onTouchEnd={(event) => {
                  const endX = event.changedTouches[0]?.clientX;
                  if (touchStartX.current !== null && endX !== undefined && Math.abs(endX - touchStartX.current) > 55) {
                    setReplyTo(msg);
                  }
                  touchStartX.current = null;
                }}
              >
                {room !== 'direct' && (
                  <span className="mb-1 inline-flex items-center gap-1.5 px-2 text-[11px] font-medium text-muted-foreground">
                    {msg.avatarUrl ? (
                      <img
                        src={msg.avatarUrl}
                        alt=""
                        className="size-5 rounded-full object-cover"
                      />
                    ) : (
                      <UserCircle className="size-5" aria-hidden="true" />
                    )}
                    {senderLabel}
                  </span>
                )}
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={selectionMode ? selectedMessageIds.includes(msg.id) : selectedMessageId === msg.id}
                  aria-label={room === 'direct'
                    ? `${selectionMode ? 'Toggle selection for' : 'Select'} message`
                    : `${selectionMode ? 'Toggle selection for' : 'Select'} message from ${senderLabel}`}
                  onClick={() => {
                    if (selectionMode) {
                      toggleMultiSelection(msg);
                      return;
                    }
                    setSelectedMessageId((current) => current === msg.id ? null : msg.id);
                    setActionsMessageId(null);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (selectionMode) {
                        toggleMultiSelection(msg);
                        return;
                      }
                      setSelectedMessageId((current) => current === msg.id ? null : msg.id);
                      setActionsMessageId(null);
                    }
                  }}
                  className={cn(
                  "whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm",
                  isMe
                    ? "rounded-tl-sm bg-primary text-primary-foreground"
                    : "rounded-tr-sm border bg-card"
                )}>
                  {msg.replyTo && (
                    <div className="mb-2 border-l-2 border-current/40 pl-2 text-xs opacity-80">
                      {room !== 'direct' && (
                        <p>{getSenderLabel(msg.replyTo.username, msg.replyTo.displayName)}</p>
                      )}
                      <p className="line-clamp-2">{msg.replyTo.content}</p>
                    </div>
                  )}
                  {msg.content && <p>{msg.content}</p>}
                  {msg.attachments.map((attachment) => {
                    const url = attachmentUrls[attachment.id];
                    if (attachment.contentType.startsWith('image/')) {
                      return url ? (
                        <img
                          key={attachment.id}
                          src={url}
                          alt={attachment.fileName}
                          className="mt-2 max-h-64 max-w-full rounded-lg object-contain"
                        />
                      ) : <p key={attachment.id} className="mt-2 text-xs">Loading {attachment.fileName}...</p>;
                    }
                    if (attachment.contentType.startsWith('audio/')) {
                      return url ? (
                        <audio key={attachment.id} controls src={url} className="mt-2 max-w-full" />
                      ) : <p key={attachment.id} className="mt-2 text-xs">Loading {attachment.fileName}...</p>;
                    }
                    return (
                      <a
                        key={attachment.id}
                        href={url}
                        download={attachment.fileName}
                        className="mt-2 flex items-center gap-2 rounded-lg bg-background/70 p-2 text-xs underline-offset-2 hover:underline"
                      >
                        <FileText className="size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-all">{attachment.fileName}</span>
                      </a>
                    );
                  })}
                </div>
                <time dateTime={msg.createdAt} title={formatMessageDateTime(msg.createdAt)} className="mt-1 px-2 text-[10px] text-muted-foreground">
                  {formatMessageDateTime(msg.createdAt)}
                </time>
                {(msg.isPinned || msg.isStarred) && (
                  <div className="mt-1 flex gap-2 px-1 text-muted-foreground" aria-label="Message saved or pinned">
                    {msg.isPinned && <Pin className="h-3.5 w-3.5" aria-label="Pinned" />}
                    {msg.isStarred && <Star className="h-3.5 w-3.5 fill-current" aria-label="Starred privately" />}
                  </div>
                )}
                {selectedMessageId === msg.id && (
                  <DropdownMenu open={actionsMessageId === msg.id} onOpenChange={(open) => setActionsMessageId(open ? msg.id : null)}>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Message information and actions" title="Message information and actions">
                        <Info className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align={isMe ? 'start' : 'end'}>
                      <DropdownMenuItem onSelect={() => setReplyTo(msg)}><Reply /> Reply</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => {
                        void navigator.clipboard.writeText(msg.content)
                          .then(() => toast({ description: 'Message copied.' }))
                          .catch(() => toast({ title: 'Could not copy message', description: 'Clipboard access was denied.', variant: 'destructive' }));
                      }}><Copy /> Copy</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => startForwarding([msg])}><Forward /> Forward</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuSub>
                        <DropdownMenuSubTrigger><Pin /> Pin</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent>
                          <DropdownMenuItem onSelect={() => void pinMessage(msg, 'everyone')}>Pin for everyone</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => void pinMessage(msg, 'me')}>Pin for me</DropdownMenuItem>
                        </DropdownMenuSubContent>
                      </DropdownMenuSub>
                      {msg.isPinnedByMe && <DropdownMenuItem onSelect={() => void unpinMessage(msg)}><Pin /> Unpin</DropdownMenuItem>}
                      <DropdownMenuItem onSelect={() => void toggleStar(msg)}>
                        {msg.isStarred ? <Heart className="fill-current" /> : <Star />}
                        {msg.isStarred ? 'Remove star' : 'Star privately'}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => {
                        setSelectionMode(true);
                        setSelectedMessageIds([msg.id]);
                        setSelectedMessageId(null);
                      }}><CheckSquare /> Select</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void reportMessage(msg)}><Flag /> Report</DropdownMenuItem>
                      {isMe && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void deleteMessages([msg.id])}>
                            <Trash2 /> Delete
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          })
        )}
        {loadError && messages.length > 0 && (
          <p role="status" className="text-center text-xs text-muted-foreground">
            Could not refresh messages. Retrying automatically.
          </p>
        )}
      </div>
      <div className="mt-auto flex-shrink-0 border-t bg-card p-3 sm:p-4">
        {selectionMode && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-md bg-muted p-2 text-sm">
            <span className="mr-auto">{selectedMessageIds.length} selected</span>
            <Button type="button" size="sm" variant="outline" disabled={!selectedMessageIds.length} onClick={() => startForwarding(messages.filter((item) => selectedMessageIds.includes(item.id)))}>
              <Forward className="mr-1 h-4 w-4" /> Forward
            </Button>
            <Button type="button" size="sm" variant="destructive" disabled={!selectedMessageIds.some((id) => messages.some((item) => item.id === id && item.userId === userId))} onClick={() => void deleteMessages(selectedMessageIds)}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete mine
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => {
              setSelectionMode(false);
              setSelectedMessageIds([]);
            }}>Done</Button>
          </div>
        )}
        {replyTo && (
          <div className="mb-2 flex items-start justify-between rounded-md bg-muted p-2 text-xs">
            <div>
              <p className="font-medium">Replying to {getSenderLabel(replyTo.username, replyTo.displayName) || 'message'}</p>
              <p className="line-clamp-1">{replyTo.content}</p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setReplyTo(null)}>Cancel</Button>
          </div>
        )}
        {forwardMessages.length > 0 && (
          <div className="mb-2 space-y-2 rounded-md bg-muted p-2 text-xs">
            <p>Forwarding {forwardMessages.length} message{forwardMessages.length === 1 ? '' : 's'}:</p>
            <p className="line-clamp-2">{forwardMessages.slice(0, 3).map((item) => `${getSenderLabel(item.username, item.displayName) || 'Message'}: ${item.content}`).join(' · ')}</p>
            <div className="flex gap-2">
              <select
                aria-label="Forward to member"
                value={forwardToUserId ?? ''}
                onChange={(event) => setForwardToUserId(event.target.value ? Number(event.target.value) : null)}
                className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1"
              >
                <option value="">Choose a member</option>
                {users.map((member) => (
                  <option key={member.id} value={member.id}>@{member.username}</option>
                ))}
              </select>
              <Button type="button" size="sm" disabled={!forwardToUserId} onClick={() => {
                if (!forwardToUserId) return;
                const forwarded = forwardMessages.map((item) =>
                  `Forwarded from ${getSenderLabel(item.username, item.displayName) || 'a direct message'}: ${item.content}`,
                ).join('\n\n');
                void sendMessage(forwarded, null, forwardToUserId)
                  .then(() => {
                    toast({ description: 'Message forwarded.' });
                    setForwardMessages([]);
                    setForwardToUserId(null);
                    setSelectionMode(false);
                    setSelectedMessageIds([]);
                  })
                  .catch((error: unknown) => toast({
                    title: 'Could not forward message',
                    description: error instanceof Error ? error.message : 'Please try again.',
                    variant: 'destructive',
                  }));
              }}>Forward</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setForwardMessages([])}>Cancel</Button>
            </div>
          </div>
        )}
        {selectedFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2" aria-label="Selected attachments">
            {selectedFiles.map((file, index) => (
              <span key={`${file.name}-${index}`} className="inline-flex max-w-full items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs">
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="max-w-48 truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setSelectedFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                  className="rounded-full p-0.5 hover:bg-background"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
        <input
          ref={attachmentInputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,image/jpeg,image/png,image/webp,audio/aac,audio/mp4,audio/mpeg,audio/ogg,audio/wav,audio/webm,audio/x-wav"
          className="sr-only"
          aria-label="Choose attachments"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Take or choose a photo"
          onChange={(event) => {
            addFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-full"
            aria-label="Attach a document, image, or audio file"
            title="Attach a file"
            onClick={() => attachmentInputRef.current?.click()}
            disabled={isSending || isProcessingAttachments || selectedFiles.length >= MAX_CHAT_ATTACHMENTS}
          >
            <Paperclip className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-10 shrink-0 rounded-full"
            aria-label="Take a photo"
            title="Take a photo"
            onClick={() => cameraInputRef.current?.click()}
            disabled={isSending || isProcessingAttachments || selectedFiles.length >= MAX_CHAT_ATTACHMENTS}
          >
            <Camera className="size-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant={isRecording ? 'destructive' : 'ghost'}
            size="icon"
            className="size-10 shrink-0 rounded-full"
            aria-label={isRecording ? 'Stop audio recording' : 'Record an audio message'}
            title={isRecording ? 'Stop recording' : 'Record audio'}
            onClick={isRecording ? stopVoiceRecording : () => void startVoiceRecording()}
            disabled={isSending || isProcessingAttachments || (!isRecording && selectedFiles.length >= MAX_CHAT_ATTACHMENTS)}
          >
            {isRecording ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
          </Button>
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={room === 'direct' ? 'Message privately...' : 'Type a message...'}
            aria-label="Write a message"
            className="h-11 min-w-0 flex-1 rounded-full border-transparent bg-muted/60 px-4 focus-visible:ring-1"
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Send message"
            disabled={(!message.trim() && selectedFiles.length === 0) || isSending || isProcessingAttachments || isRecording}
            className="size-11 flex-shrink-0 rounded-full shadow-sm"
          >
            <Send className="size-4" />
          </Button>
        </form>
      </div>
    </Card>
  );
}

function AskPastor() {
  const [question, setQuestion] = useState('');
  const [topic, setTopic] = useState<(typeof QUESTION_TOPICS)[number]>('Other');
  const [followUpDraft, setFollowUpDraft] = useState<Record<number, string>>({});
  const [sendingFollowUp, setSendingFollowUp] = useState<number | null>(null);
  const queryClient = useQueryClient();
  const { getToken } = useAuth();
  const { toast } = useToast();
  const { data, isLoading } = useListMyQuestions();
  const submitQ = useSubmitQuestion();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;

    submitQ.mutate(
      { data: { content: question, topic } },
      {
        onSuccess: () => {
          setQuestion('');
          queryClient.invalidateQueries({ queryKey: getListMyQuestionsQueryKey() });
        }
      }
    );
  };

  const submitFollowUp = async (event: React.FormEvent, questionId: number) => {
    event.preventDefault();
    const content = followUpDraft[questionId]?.trim();
    if (!content || sendingFollowUp !== null) return;
    setSendingFollowUp(questionId);
    try {
      const sessionToken = await getToken();
      if (!sessionToken) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch(`/api/questions/${questionId}/followups`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });
      const result = await response.json().catch(() => ({
        detail: 'Could not save your follow-up.',
      }));
      if (!response.ok) throw new Error(result.detail || 'Could not save your follow-up.');
      setFollowUpDraft((drafts) => ({ ...drafts, [questionId]: '' }));
      await queryClient.invalidateQueries({ queryKey: getListMyQuestionsQueryKey() });
      toast({ description: 'Follow-up sent to the pastoral team.' });
    } catch (error) {
      toast({
        title: 'Could not send follow-up',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSendingFollowUp(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-0 md:pt-4 space-y-6">
      <Card className="bg-primary/5 border-primary/20">
        <CardContent className="p-4 md:p-6">
          <h2 className="font-serif text-lg text-primary mb-2">Ask a Question</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Have a question about faith, the Bible, or life? Ask here. Only the pastoral team will see who asked.
          </p>
          <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block space-y-1.5 text-sm font-medium">
            Topic
            <select
              value={topic}
              onChange={(event) => setTopic(event.target.value as (typeof QUESTION_TOPICS)[number])}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              {QUESTION_TOPICS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
            <Textarea 
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="What's on your mind?"
              className="resize-none bg-background"
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={!question.trim() || submitQ.isPending}>
                Submit Question
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h3 className="font-semibold text-lg">Your Questions</h3>
        {isLoading ? (
          <div className="animate-pulse space-y-4">
            <div className="h-24 bg-muted rounded-xl"></div>
          </div>
        ) : data?.questions?.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-8">You haven't asked any questions yet.</p>
        ) : (
          data?.questions?.map((q) => (
            <Card key={q.id} className="overflow-hidden">
              <div className="p-4 bg-muted/30">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-mono text-muted-foreground bg-background px-2 py-1 rounded">Ticket: {q.ticketCode}</span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <span className="rounded-full bg-primary/10 px-2 py-1 text-[11px] font-medium text-primary">{q.topic}</span>
                    <span className="rounded-full bg-muted px-2 py-1 text-[11px] font-medium">{q.answer ? 'Answered' : 'Pending'}</span>
                  </div>
                </div>
                <p className="mb-2 text-xs text-muted-foreground">{formatDate(q.createdAt)}</p>
                <p className="font-medium text-sm">{q.content}</p>
              </div>
              {q.answer ? (
                <div className="p-4 border-t border-secondary/20 bg-secondary/5">
                  <p className="text-xs font-bold text-secondary uppercase tracking-wider mb-2">Pastoral Response</p>
                  <p className="text-sm">{q.answer}</p>
                </div>
              ) : (
                <div className="p-3 border-t bg-card text-xs text-muted-foreground flex items-center justify-center italic">
                  Awaiting response...
                </div>
              )}
              {(() => {
                const followups = (q as typeof q & { followups?: QuestionFollowUp[] }).followups ?? [];
                return (
                  <div className="space-y-3 border-t p-4">
                    <h4 className="text-sm font-semibold">Follow-up thread</h4>
                    {followups.map((followup) => (
                      <div key={followup.id} className="rounded-lg bg-muted/40 p-3">
                        <p className="whitespace-pre-wrap break-words text-sm">{followup.content}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{formatDate(followup.createdAt)}</p>
                      </div>
                    ))}
                    <form onSubmit={(event) => void submitFollowUp(event, q.id)} className="space-y-2">
                      <Textarea
                        value={followUpDraft[q.id] ?? ''}
                        onChange={(event) => setFollowUpDraft((drafts) => ({
                          ...drafts,
                          [q.id]: event.target.value,
                        }))}
                        rows={2}
                        maxLength={4000}
                        placeholder="Add context or ask a follow-up..."
                        aria-label={`Follow up on question ${q.ticketCode}`}
                      />
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={!followUpDraft[q.id]?.trim() || sendingFollowUp !== null}
                        >
                          {sendingFollowUp === q.id ? 'Sending…' : 'Send follow-up'}
                        </Button>
                      </div>
                    </form>
                  </div>
                );
              })()}
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
