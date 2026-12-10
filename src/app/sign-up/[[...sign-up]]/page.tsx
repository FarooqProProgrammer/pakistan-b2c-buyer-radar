import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/AuthShell";
import { isClerkConfigured } from "@/lib/auth-config";

export default function SignUpPage() {
  return (
    <AuthShell title="Create account" configured={isClerkConfigured()}>
      <SignUp />
    </AuthShell>
  );
}
