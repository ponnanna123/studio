 "use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/auth-context';
import { Loader2 } from 'lucide-react';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // This effect will run whenever the loading or user state changes.
    // We wait until the authentication state is fully resolved (loading is false).
    if (!loading) {
      if (user) {
        // If there's a user, they are logged in. Redirect to the dashboard.
        router.push('/dashboard');
      } else {
        // If there's no user, they need to log in.
        router.push('/login');
      }
    }
    // The dependency array ensures this runs only when auth state changes.
  }, [user, loading, router]);

  // Display a loader while the authentication state is being determined.
  // This is crucial for handling redirects correctly without flashing content.
  return (
    <div className="flex h-screen w-full items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}
