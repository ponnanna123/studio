"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { createDocument, getDocumentsForUser, getSharedDocumentsForUser, type Document } from '@/services/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { UserNav } from '@/components/user-nav';
import { Loader2, Plus, Code2, Users, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [myDocuments, setMyDocuments] = useState<Document[]>([]);
  const [sharedDocuments, setSharedDocuments] = useState<Document[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [newDocName, setNewDocName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.push('/login');
      return;
    }

    const fetchDocuments = async () => {
      setIsLoadingDocs(true);
      try {
        const [userDocs, sharedDocs] = await Promise.all([
          getDocumentsForUser(user.uid),
          getSharedDocumentsForUser(user.uid),
        ]);
        setMyDocuments(userDocs);
        setSharedDocuments(sharedDocs);
      } catch (error) {
        console.error("Error fetching documents:", error);
      } finally {
        setIsLoadingDocs(false);
      }
    };

    fetchDocuments();
  }, [user, loading, router]);

  const handleCreateDocument = async () => {
    if (!newDocName.trim() || !user) return;
    setIsCreating(true);
    try {
      const newDocId = await createDocument(user, newDocName.trim());
      router.push(`/editor/${newDocId}`);
    } catch (error) {
      console.error("Error creating document:", error);
    } finally {
      setIsCreating(false);
      setNewDocName('');
      setIsDialogOpen(false);
    }
  };

  const DocumentCard = ({ doc }: { doc: Document }) => (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.2 }}
      className="cursor-pointer"
      onClick={() => router.push(`/editor/${doc.id}`)}
    >
      <Card className="hover:bg-accent transition-colors h-full flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="w-5 h-5 text-primary" />
            <span className="truncate">{doc.name}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-grow">
          <p className="text-sm text-muted-foreground">
            Created by {doc.ownerName}
          </p>
        </CardContent>
        <CardFooter>
            <p className="text-xs text-muted-foreground">
                Last updated {formatDistanceToNow(doc.updatedAt.toDate(), { addSuffix: true })}
            </p>
        </CardFooter>
      </Card>
    </motion.div>
  );

  if (loading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-3">
          <Code2 className="h-8 w-8 text-primary" />
          <h1 className="text-2xl font-bold tracking-tighter">CodeLoom Dashboard</h1>
        </div>
        <UserNav />
      </header>
      <main className="p-4 md:p-8">
        <div className="flex items-center justify-between mb-8">
            <h2 className="text-3xl font-semibold tracking-tight">Your Workspaces</h2>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                    <Button>
                        <Plus className="mr-2 h-4 w-4" /> New File
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                    <DialogTitle>Create a new document</DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <Input 
                            placeholder="Enter document name..."
                            value={newDocName}
                            onChange={(e) => setNewDocName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateDocument()}
                        />
                    </div>
                    <DialogFooter>
                    <Button onClick={handleCreateDocument} disabled={isCreating || !newDocName.trim()}>
                        {isCreating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                        Create
                    </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>

        {isLoadingDocs ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardHeader><div className="h-6 w-3/4 bg-muted rounded-md animate-pulse" /></CardHeader>
                <CardContent><div className="h-4 w-1/2 bg-muted rounded-md animate-pulse" /></CardContent>
                <CardFooter><div className="h-3 w-1/3 bg-muted rounded-md animate-pulse" /></CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <>
            <div className="mb-12">
                <div className="flex items-center gap-3 mb-4">
                    <FileText className="w-6 h-6 text-primary" />
                    <h3 className="text-xl font-semibold">My Files</h3>
                </div>
                <AnimatePresence>
                    {myDocuments.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                            {myDocuments.map((doc) => <DocumentCard key={doc.id} doc={doc} />)}
                        </div>
                    ) : (
                        <p className="text-muted-foreground">You haven't created any documents yet.</p>
                    )}
                </AnimatePresence>
            </div>

            <div>
                <div className="flex items-center gap-3 mb-4">
                    <Users className="w-6 h-6 text-primary" />
                    <h3 className="text-xl font-semibold">Shared With Me</h3>
                </div>
                <AnimatePresence>
                    {sharedDocuments.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {sharedDocuments.map((doc) => <DocumentCard key={doc.id} doc={doc} />)}
                        </div>
                    ) : (
                        <p className="text-muted-foreground">No documents have been shared with you.</p>
                    )}
                </AnimatePresence>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
