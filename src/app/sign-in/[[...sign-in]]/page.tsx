import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";
import { isClerkConfigured } from "@/lib/auth-config";

export default function SignInPage() {
  return (
    <AuthShell title="Sign in" configured={isClerkConfigured()}>
      <SignIn />
    </AuthShell>
  );
}
