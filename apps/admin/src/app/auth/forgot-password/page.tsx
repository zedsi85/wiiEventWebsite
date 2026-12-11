import { AuthCard } from "../auth-card";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Forgot your password?" description="Enter the email of your staff account. We will send you a link to choose a new password.">
      <ForgotForm />
    </AuthCard>
  );
}
