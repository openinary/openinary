"use client";

import { AuBtn, AuHead, AuInput, AuSplit } from "@openinary/dashboard";
import { Skeleton } from "skullet/react";

import { useVersion } from "@/components/sidebar/version-display";

/** The signed-out frame of self-hosted: the instance's version on the right. */
export function SelfAuthSplit({ title, children }: { title: string; children: React.ReactNode }) {
  const version = useVersion();
  return (
    <AuSplit title={title} version={version} shot="/auth-shot.webp" foot={<span>© Openinary {new Date().getFullYear()}</span>}>
      {children}
    </AuSplit>
  );
}

const SAMPLE_FIELDS = ["Your name", "Email", "Password", "Workspace name"];

/**
 * The form's shape while the setup check runs: the real form parts with
 * sample labels, drawn by skullet (one per page, so each recalls its own).
 */
export function AuthSkeleton({ id, fields }: { id: string; fields: number }) {
  const labels = fields === 2 ? ["Email", "Password"] : SAMPLE_FIELDS.slice(0, fields);
  return (
    <Skeleton loading id={id} label="Loading">
      <AuHead title="Sign in to Openinary" />
      <div className="au-stack" style={{ marginTop: 20 }}>
        {labels.map((l) => (
          <AuInput key={l} label={l} readOnly />
        ))}
        <AuBtn pri>Continue</AuBtn>
      </div>
    </Skeleton>
  );
}
