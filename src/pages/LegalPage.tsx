import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/constants";

interface LegalPageProps {
  kind: "terms" | "privacy";
}

const CONTENT = {
  terms: {
    title: "Terms of Service",
    intro:
      "These are placeholder terms for the Roll & Load demo build. They are not legal advice and must be reviewed before launch.",
    sections: [
      ["Using the service", "Roll & Load lets customers place pickup orders by scanning a QR code at a participating outlet. Orders are paid before preparation."],
      ["Orders and payment", "This demo does not process real payments. When a live payment provider is connected, refunds follow the outlet's policy."],
      ["Loyalty programme", "Loyalty rewards are issued by the outlet and follow the rules configured in the owner dashboard, including daily caps and expiry."],
    ],
  },
  privacy: {
    title: "Privacy Policy",
    intro:
      "This is a placeholder privacy policy for the Roll & Load demo build and must be reviewed before launch.",
    sections: [
      ["What we collect", "We store the phone number and name you give at checkout so the outlet can prepare your order and run the loyalty card."],
      ["How it is used", "Your phone number identifies your loyalty progress and order history at that business only."],
      ["Dummy data notice", "In this demo everything is dummy data that lives in your browser. Nothing is sent to a real server."],
    ],
  },
} as const;

export default function LegalPage({ kind }: LegalPageProps) {
  const content = CONTENT[kind];
  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      <div className="mb-6 flex items-center gap-3">
        <img src="/logo.jpg" alt="" className="h-10 w-10 rounded-lg" />
        <div>
          <p className="font-heading text-base font-semibold">{BRAND.name}</p>
          <p className="text-xs text-muted-foreground">{BRAND.tagline}</p>
        </div>
      </div>
      <h1 className="font-heading text-2xl font-semibold">{content.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{content.intro}</p>

      <div className="mt-6 space-y-4">
        {content.sections.map(([heading, body]) => (
          <Card key={heading}>
            <CardContent className="space-y-1 p-4">
              <h2 className="font-heading text-sm font-semibold">{heading}</h2>
              <p className="text-sm text-muted-foreground">{body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-8">
        <Button asChild variant="outline">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </div>
    </div>
  );
}
