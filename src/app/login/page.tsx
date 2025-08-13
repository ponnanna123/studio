"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Code2, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';

export default function LoginPage() {
  const { user, loading, signInWithGoogle } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Redirect to dashboard if user is already loaded and authenticated.
    if (!loading && user) {
      router.push('/dashboard');
    }
  }, [user, loading, router]);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error("Google Sign-In Error:", error);
    }
  };
  
  // While Firebase is initializing, show a loader. This prevents a flash of the login
  // page for users who are already logged in or are in the process of being authenticated
  // after a redirect.
  if (loading) {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
    );
  }
  
  // Only render the login page if we are done loading and there is no user.
  // This prevents the login UI from flashing on screen for authenticated users
  // before the redirect to the dashboard happens.
  if (!loading && !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background overflow-hidden">
          <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="text-center p-8"
          >
              <div className="flex justify-center mb-6">
                  <Code2 className="h-16 w-16 text-primary" />
              </div>
              <h1 className="text-5xl font-bold mb-4 tracking-tighter">Welcome to CodeLoom</h1>
              <p className="text-muted-foreground mb-8 text-lg">The futuristic way to code together.</p>
              <Button onClick={handleGoogleSignIn} size="lg">
                  <svg className="mr-2 h-5 w-5" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512"><path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 126 23.4 172.9 61.9l-76.3 64.5C308.6 102.3 282.1 92 248 92c-71.8 0-130 58.2-130 130s58.2 130 130 130c79.1 0 113.3-57.7 119.4-88.2h-119.4v-97.7h236.5c2.3 12.7 3.9 26.9 3.9 41.8z"></path></svg>
                  Sign in with Google
              </Button>
          </motion.div>
      </div>
    );
  }

  // If we are not loading and have a user, it means the useEffect is about to redirect.
  // Show a loader to avoid any layout shifts.
  return (
    <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
