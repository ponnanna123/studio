"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Editor, { Monaco } from "@monaco-editor/react";
import * as Y from "yjs";
import type { WebrtcProvider } from "y-webrtc";
import type { MonacoBinding } from "y-monaco";
import type { editor } from "monaco-editor";

import { suggestCodeSnippets } from "@/ai/flows/suggest-code-snippets";
import { getDocument, inviteUserToDocument, type Document } from "@/services/firestore";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { Loader2, Settings, Code2, Copy, Bot, UserPlus, Share2, ArrowLeft, Check, AlertTriangle } from "lucide-react";
import { UserNav } from "@/components/user-nav";
import { userColors, getInitials } from "@/lib/utils";

type EditorOptions = editor.IStandaloneEditorConstructionOptions;
type AwarenessState = { user: { name: string; color: string; photoURL: string | null } };
type Collaborator = AwarenessState & { id: number };

const LANGUAGES = ["typescript", "javascript", "python", "css", "html", "json", "markdown"];

export default function EditorPage({ params }: { params: { id: string } }) {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const { toast } = useToast();
  const { user, loading } = useAuth();
  const router = useRouter();

  const [docInfo, setDocInfo] = useState<Document | null>(null);
  const [permission, setPermission] = useState<'owner' | 'collaborator' | 'none'>('none');

  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebrtcProvider | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  
  const [language, setLanguage] = useState("typescript");
  const [theme] = useState("vs-dark");
  const [fontSize, setFontSize] = useState(14);
  const [minimap, setMinimap] = useState(true);
  const [lineNumbers, setLineNumbers] = useState<EditorOptions["lineNumbers"]>("on");
  
  const [collaborators, setCollaborators] = useState<Map<number, Collaborator>>(new Map());
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize Yjs, provider, and editor binding
  useEffect(() => {
    if (loading || !user || !docInfo || permission === 'none') return;
  
    const initYjs = async () => {
      // Ensure we only initialize once
      if (providerRef.current) return;
  
      const { WebrtcProvider } = await import("y-webrtc");
  
      const ydoc = new Y.Doc();
      ydocRef.current = ydoc;
  
      // Use the document ID for the room name to isolate collaboration sessions
      const provider = new WebrtcProvider(`codeloom-room-${params.id}`, ydoc, {
        signaling: ['wss://signaling.yjs.dev'],
      });
      providerRef.current = provider;
  
      const awareness = provider.awareness;
  
      const randomColor = userColors[Math.floor(Math.random() * userColors.length)];
      awareness.setLocalStateField("user", {
        name: user.displayName || 'Anonymous',
        color: randomColor,
        photoURL: user.photoURL,
      });
  
      const handleAwarenessChange = () => {
        setCollaborators(new Map(awareness.getStates() as any));
      };
      
      awareness.on("change", handleAwarenessChange);
      handleAwarenessChange();
  
      // Bind to editor if it's already mounted
      if (editorRef.current) {
        bindEditor(ydoc, awareness);
      }
    };
  
    initYjs();
  
    // Cleanup on unmount
    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
      if (providerRef.current) {
        providerRef.current.disconnect();
        providerRef.current = null;
      }
      if (ydocRef.current) {
        ydocRef.current.destroy();
        ydocRef.current = null;
      }
    };
  }, [user, loading, params.id, docInfo, permission]);

  // Fetch document info and check permissions
  useEffect(() => {
    if (!user) return;
    const fetchDocInfo = async () => {
      try {
        const doc = await getDocument(params.id);
        if (doc) {
          setDocInfo(doc);
          if (doc.owner === user.uid) {
            setPermission('owner');
          } else if (doc.collaborators.includes(user.uid)) {
            setPermission('collaborator');
          } else {
            setPermission('none');
          }
        } else {
          setPermission('none');
        }
      } catch (error) {
        console.error("Error fetching document info:", error);
        setPermission('none');
      }
    };
    fetchDocInfo();
  }, [user, params.id]);


  const bindEditor = async (ydoc: Y.Doc, awareness: WebrtcProvider['awareness']) => {
    if (!editorRef.current || bindingRef.current) return;

    const { MonacoBinding } = await import("y-monaco");
    const ytext = ydoc.getText("monaco");
    const model = editorRef.current.getModel();

    if (model) {
        ytext.observe(event => {
            const code = event.target.toString();
            debouncedGetAiSuggestions(code, language);
        });
        bindingRef.current = new MonacoBinding(ytext, model, new Set([editorRef.current]), awareness);
    }
  };

  const debouncedGetAiSuggestions = useCallback((code: string, lang: string) => {
    if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
    }
    debounceTimeoutRef.current = setTimeout(() => {
        if (code.trim().length > 10) {
            getAiSuggestions(code, lang);
        } else {
            setSuggestions([]);
        }
    }, 1500);
  }, [getAiSuggestions]);

  const getAiSuggestions = useCallback((codeContext: string, programmingLanguage: string) => {
    setLoadingSuggestions(true);
    suggestCodeSnippets({ codeContext, programmingLanguage })
      .then((res) => setSuggestions(res.suggestions))
      .catch((err) => {
        console.error("Error getting AI suggestions:", err);
        setSuggestions([]);
        toast({
          variant: "destructive",
          title: "AI Suggestion Error",
          description: "Could not fetch suggestions. Please try again later.",
        });
      })
      .finally(() => setLoadingSuggestions(false));
  }, [toast]);
  

  function handleEditorDidMount(editor: editor.IStandaloneCodeEditor, monaco: Monaco) {
    editorRef.current = editor;
    if (ydocRef.current && providerRef.current?.awareness) {
        bindEditor(ydocRef.current, providerRef.current.awareness);
    }
  }

  const insertSnippet = (snippet: string) => {
    if (!editorRef.current) return;
    const editor = editorRef.current;
    const selection = editor.getSelection();
    if (selection) {
      editor.executeEdits("snippet-inserter", [{ range: selection, text: snippet, forceMoveMarkers: true }]);
      editor.focus();
    }
  };

  const handleInvite = async () => {
    if (!inviteEmail.trim() || !docInfo || permission !== 'owner') return;
    setIsInviting(true);
    try {
        await inviteUserToDocument(docInfo.id, inviteEmail.trim());
        toast({
            title: "Invitation Sent!",
            description: `${inviteEmail} has been invited to collaborate.`
        });
        setInviteEmail("");
    } catch (error: any) {
        toast({
            variant: "destructive",
            title: "Invitation Failed",
            description: error.message || "Could not invite user. Please try again."
        });
    } finally {
        setIsInviting(false);
    }
  };

  const editorOptions: EditorOptions = {
    fontFamily: "'Source Code Pro', monospace",
    fontSize,
    minimap: { enabled: minimap },
    lineNumbers,
    scrollBeyondLastLine: false,
    automaticLayout: true,
    readOnly: permission === 'none',
  };

  if (loading || !docInfo) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (permission === 'none') {
    return (
        <div className="flex h-screen w-full items-center justify-center flex-col gap-4">
            <AlertTriangle className="h-12 w-12 text-destructive" />
            <h2 className="text-2xl font-semibold">Access Denied</h2>
            <p className="text-muted-foreground">You do not have permission to view this document.</p>
            <Button onClick={() => router.push('/dashboard')}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Go to Dashboard
            </Button>
        </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex flex-col h-screen bg-background text-foreground font-body">
        <header className="flex items-center justify-between px-4 py-2 border-b shrink-0">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.push('/dashboard')}>
                <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex items-center gap-2">
              <Code2 className="h-7 w-7 text-primary" />
              <h1 className="text-xl font-semibold truncate">{docInfo.name}</h1>
            </div>
            <Separator orientation="vertical" className="h-6" />
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Select Language" />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((lang) => (
                  <SelectItem key={lang} value={lang}>
                    {lang.charAt(0).toUpperCase() + lang.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {[...collaborators.values()].map((c) => (
                <Tooltip key={c.id}>
                  <TooltipTrigger asChild>
                    <Avatar className="border-2" style={{ borderColor: c.user.color }}>
                        <AvatarImage src={c.user.photoURL ?? ''} alt={c.user.name} />
                        <AvatarFallback style={{ backgroundColor: c.user.color, color: 'white' }}>
                        {getInitials(c.user.name)}
                      </AvatarFallback>
                    </Avatar>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{c.user.name}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="outline">
                        <Share2 className="mr-2"/>
                        Share
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Share with others</DialogTitle>
                        <DialogDescription>
                            {permission === 'owner' 
                                ? "Enter the email of the user you want to invite." 
                                : "Only the owner can invite new collaborators."}
                        </DialogDescription>
                    </DialogHeader>
                    {permission === 'owner' && (
                        <div className="flex items-center space-x-2 py-4">
                            <Input 
                                type="email"
                                placeholder="user@example.com"
                                value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                            />
                            <Button onClick={handleInvite} disabled={isInviting}>
                                {isInviting ? <Loader2 className="animate-spin" /> : <UserPlus />}
                            </Button>
                        </div>
                    )}
                    <DialogFooter>
                        <div className="w-full">
                            <h4 className="font-semibold mb-2">Collaborators</h4>
                            <div className="space-y-2">
                                {[...collaborators.values()].map(c => (
                                    <div key={c.id} className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Avatar className="h-8 w-8">
                                                <AvatarImage src={c.user.photoURL ?? ''} />
                                                <AvatarFallback>{getInitials(c.user.name)}</AvatarFallback>
                                            </Avatar>
                                            <span>{c.user.name}</span>
                                        </div>
                                        <span className="text-sm text-muted-foreground">{c.id === providerRef.current?.awareness.clientID ? 'You' : ''}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <UserNav />
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Settings className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Editor Settings</SheetTitle>
                </SheetHeader>
                <div className="grid gap-6 py-6">
                  <div className="grid grid-cols-2 items-center gap-4">
                    <Label>Font Size</Label>
                    <Input type="number" value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value, 10))} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Minimap</Label>
                    <Switch checked={minimap} onCheckedChange={setMinimap} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Line Numbers</Label>
                    <Switch checked={lineNumbers === 'on'} onCheckedChange={(c) => setLineNumbers(c ? 'on' : 'off')} />
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_350px] gap-4 p-4 overflow-hidden">
          <div className="relative rounded-lg border shadow-sm h-full w-full overflow-hidden bg-muted/20">
            <Editor
              height="100%"
              language={language}
              theme={theme}
              options={editorOptions}
              onMount={handleEditorDidMount}
            />
          </div>
          <aside className="flex flex-col gap-4 overflow-hidden">
            <div className="flex-1 flex flex-col rounded-lg border shadow-sm overflow-hidden">
              <header className="p-4 flex items-center justify-between border-b">
                <div className="flex items-center gap-2">
                  <Bot className="h-6 w-6 text-primary" />
                  <h3 className="text-lg font-semibold">AI Suggestions</h3>
                </div>
                {loadingSuggestions && <Loader2 className="h-5 w-5 animate-spin" />}
              </header>
              <div className="flex-1 overflow-y-auto p-4">
                  {suggestions.length === 0 && !loadingSuggestions ? (
                    <div className="text-center text-muted-foreground pt-10">
                      <p>Start typing and AI will suggest code snippets.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {suggestions.map((suggestion, index) => (
                        <div key={index} className="bg-muted/50 rounded-lg border">
                          <div className="p-3 text-sm text-muted-foreground">Suggestion {index + 1}</div>
                          <div className="p-3 pt-0">
                            <pre className="font-code text-sm bg-background p-2 rounded-md overflow-x-auto"><code>{suggestion}</code></pre>
                          </div>
                          <div className="p-3 pt-0 flex justify-end gap-2 border-t">
                             <Button size="sm" variant="ghost" onClick={() => insertSnippet(suggestion)}>Insert</Button>
                            <Button size="sm" variant="outline" onClick={() => {
                              navigator.clipboard.writeText(suggestion);
                              toast({ title: "Copied to clipboard!" });
                            }}>
                              <Copy className="h-4 w-4 mr-2" />
                              Copy
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          </aside>
        </main>
      </div>
    </TooltipProvider>
  );
}
