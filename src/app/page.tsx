"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Editor, { Monaco } from "@monaco-editor/react";
import * as Y from "yjs";
// Dynamically import client-side dependencies
import type { WebrtcProvider } from "y-webrtc";
import type { MonacoBinding } from "y-monaco";

import type { editor } from "monaco-editor";

import { suggestCodeSnippets } from "@/ai/flows/suggest-code-snippets";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/context/auth-context";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Settings, Code2, Copy, Bot } from "lucide-react";
import { UserNav } from "@/components/user-nav";

type EditorOptions = editor.IStandaloneEditorConstructionOptions;
type Collaborator = { id: number; user: { name: string; color: string; } };

const LANGUAGES = ["typescript", "javascript", "python", "css", "html", "json"];
const userColors = [ "#4285F4", "#FF7043", "#34A853", "#FBBC05", "#EA4335", "#9C27B0", "#00BCD4", "#8BC34A"];

export default function CodeLoomPage() {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebrtcProvider | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  
  const { toast } = useToast();
  const { user, loading } = useAuth();
  const router = useRouter();

  const [language, setLanguage] = useState("typescript");
  const [theme, setTheme] = useState("vs-dark");
  const [fontSize, setFontSize] = useState(14);
  const [minimap, setMinimap] = useState(true);
  const [lineNumbers, setLineNumbers] = useState<EditorOptions["lineNumbers"]>("on");
  
  const [collaborators, setCollaborators] = useState<Map<number, Collaborator>>(new Map());
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [yjsReady, setYjsReady] = useState(false);
  const [editorReady, setEditorReady] = useState(false);

  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const getAiSuggestions = useCallback((codeContext: string, programmingLanguage: string) => {
    setLoadingSuggestions(true);
    suggestCodeSnippets({ codeContext, programmingLanguage })
      .then((res) => {
        setSuggestions(res.suggestions);
      })
      .catch((err) => {
        console.error("Error getting AI suggestions:", err);
        setSuggestions([]);
        toast({
          variant: "destructive",
          title: "AI Suggestion Error",
          description: "Could not fetch suggestions. Please try again later.",
        });
      })
      .finally(() => {
        setLoadingSuggestions(false);
      });
  }, [toast]);
  
  const debouncedGetAiSuggestions = useCallback((code: string, lang: string) => {
      if (debounceTimeoutRef.current) {
          clearTimeout(debounceTimeoutRef.current);
      }
      debounceTimeoutRef.current = setTimeout(() => {
          if (code.trim().length > 10) { // Only get suggestions for non-trivial code
              getAiSuggestions(code, lang);
          } else {
              setSuggestions([]);
          }
      }, 1500);
  }, [getAiSuggestions]);
  
  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.push('/login');
      return;
    }

    let provider: WebrtcProvider | null = null;
    let ydoc: Y.Doc | null = null;
    let awareness: WebrtcProvider['awareness'] | null = null;
    let binding: MonacoBinding | null = null;

    const setupYjs = async () => {
      const { WebrtcProvider } = await import("y-webrtc");
      const { MonacoBinding } = await import("y-monaco");

      ydoc = new Y.Doc();
      ydocRef.current = ydoc;

      provider = new WebrtcProvider("codeloom-room", ydoc, { signaling: ['wss://signaling.yjs.dev'] });
      providerRef.current = provider;

      awareness = provider.awareness;

      const randomColor = userColors[Math.floor(Math.random() * userColors.length)];
      
      awareness.setLocalStateField("user", {
        name: user.displayName || 'Anonymous',
        color: randomColor,
      });

      const handleAwarenessChange = () => {
        if (awareness) {
          setCollaborators(new Map(awareness.getStates()));
        }
      };
      
      awareness.on("change", handleAwarenessChange);
      handleAwarenessChange();
      setYjsReady(true);
      
      if (editorRef.current && monacoRef.current) {
        const ytext = ydoc.getText("monaco");
        const model = editorRef.current.getModel();
        
        ytext.observe(event => {
          const code = event.target.toString();
          debouncedGetAiSuggestions(code, language);
        });

        if (model) {
          binding = new MonacoBinding(ytext, model, new Set([editorRef.current]), awareness);
          bindingRef.current = binding;
          setEditorReady(true);
        }
      }
    };

    if (!providerRef.current) {
      setupYjs();
    }

    return () => {
      provider?.disconnect();
      ydoc?.destroy();
      binding?.destroy();
      providerRef.current = null;
      ydocRef.current = null;
      bindingRef.current = null;

      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [user, loading, router, language, debouncedGetAiSuggestions]);

  function handleEditorDidMount(editor: editor.IStandaloneCodeEditor, monaco: Monaco) {
    editorRef.current = editor;
    monacoRef.current = monaco;

    if (yjsReady && ydocRef.current && providerRef.current && !bindingRef.current) {
      const { MonacoBinding } = require("y-monaco");
      const ytext = ydocRef.current.getText("monaco");
      const model = editor.getModel();

      ytext.observe(event => {
        const code = event.target.toString();
        debouncedGetAiSuggestions(code, language);
      });

      if (model) {
        bindingRef.current = new MonacoBinding(ytext, model, new Set([editor]), providerRef.current.awareness);
        setEditorReady(true);
      }
    }
  }

  const insertSnippet = (snippet: string) => {
    if (!editorRef.current) return;
    const editor = editorRef.current;
    const selection = editor.getSelection();
    if (selection) {
      const id = { major: 1, minor: 1 };
      const op = { identifier: id, range: selection, text: snippet, forceMoveMarkers: true };
      editor.executeEdits("snippet-inserter", [op]);
      editor.focus();
    }
  };

  const editorOptions: EditorOptions = {
    fontFamily: "'Source Code Pro', monospace",
    fontSize,
    minimap: { enabled: minimap },
    lineNumbers,
    scrollBeyondLastLine: false,
    automaticLayout: true,
  };

  if (loading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex flex-col h-screen bg-background text-foreground font-body">
        <header className="flex items-center justify-between px-4 py-2 border-b shrink-0">
          <div className="flex items-center gap-4">
            <Code2 className="h-8 w-8 text-primary" />
            <h1 className="text-xl font-headline font-semibold">CodeLoom</h1>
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
          <div className="flex items-center gap-4">
            <div className="flex -space-x-2">
              {[...collaborators.entries()].map(([id, { user: collaboratorUser }]) => (
                <Tooltip key={id}>
                  <TooltipTrigger asChild>
                    <Avatar className="border-2" style={{ borderColor: collaboratorUser.color }}>
                      <AvatarFallback style={{ backgroundColor: collaboratorUser.color, color: 'white' }}>
                        {collaboratorUser.name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{collaboratorUser.name}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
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
                    <Label htmlFor="theme">Theme</Label>
                    <Select value={theme} onValueChange={setTheme}>
                      <SelectTrigger id="theme">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="vs-dark">Dark</SelectItem>
                        <SelectItem value="light">Light</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 items-center gap-4">
                    <Label htmlFor="font-size">Font Size</Label>
                    <Input id="font-size" type="number" value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value, 10))} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="minimap">Minimap</Label>
                    <Switch id="minimap" checked={minimap} onCheckedChange={setMinimap} />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="line-numbers">Line Numbers</Label>
                    <Switch id="line-numbers" checked={lineNumbers === 'on'} onCheckedChange={(c) => setLineNumbers(c ? 'on' : 'off')} />
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_400px] gap-4 p-4 overflow-hidden">
          <div className="relative rounded-lg border shadow-sm h-full w-full overflow-hidden">
            {!editorReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            )}
            <Editor
              height="100%"
              language={language}
              theme={theme}
              options={editorOptions}
              onMount={handleEditorDidMount}
            />
          </div>
          <aside className="flex flex-col gap-4">
            <Card className="flex-1 flex flex-col">
              <CardHeader className="flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bot className="h-6 w-6 text-primary" />
                  <CardTitle className="text-lg">AI Suggestions</CardTitle>
                </div>
                {loadingSuggestions && <Loader2 className="h-5 w-5 animate-spin" />}
              </CardHeader>
              <CardContent className="flex-1 overflow-hidden p-0">
                <ScrollArea className="h-full">
                  <div className="p-6 pt-0">
                  {suggestions.length === 0 && !loadingSuggestions ? (
                    <div className="text-center text-muted-foreground pt-10">
                      <p>Start typing to get AI-powered code suggestions.</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {suggestions.map((suggestion, index) => (
                        <Card key={index} className="bg-muted/50">
                          <CardHeader className="p-3">
                            <CardDescription>Suggestion {index + 1}</CardDescription>
                          </CardHeader>
                          <CardContent className="p-3 pt-0">
                            <pre className="font-code text-sm bg-background p-2 rounded-md overflow-x-auto"><code>{suggestion}</code></pre>
                          </CardContent>
                          <CardFooter className="p-3 pt-0 flex justify-end gap-2">
                             <Button size="sm" variant="outline" onClick={() => insertSnippet(suggestion)}>Insert</Button>
                            <Button size="sm" variant="ghost" onClick={() => {
                              navigator.clipboard.writeText(suggestion);
                              toast({ title: "Copied to clipboard!" });
                            }}>
                              <Copy className="h-4 w-4 mr-2" />
                              Copy
                            </Button>
                          </CardFooter>
                        </Card>
                      ))}
                    </div>
                  )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </aside>
        </main>
      </div>
    </TooltipProvider>
  );
}

    