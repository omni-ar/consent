import { ImageResponse } from "next/og";

/** The share image (§21 item 8): paper, ink and one vermilion seal, like the product. */
export const alt =
  "Consent: DPDP consent and data-rights tooling that runs in your own AWS account";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 80px",
        background: "#f6f4ee",
        color: "#14212b",
        fontFamily: "Georgia, serif",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 34 }}
      >
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            background: "#c8442b",
          }}
        />
        Consent
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 68,
          lineHeight: 1.08,
          maxWidth: 980,
        }}
      >
        Your patients’ data never leaves your AWS account. Every consent and
        deadline is provable.
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 26,
          color: "#5b6770",
          fontFamily: "sans-serif",
        }}
      >
        DPDP consent and data-rights tooling for healthtech teams on AWS
      </div>
    </div>,
    size,
  );
}
