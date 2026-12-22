"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/ui";
import { getSessionUserId } from "@/lib/db";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    getSessionUserId().then((id) => router.replace(id ? "/overview" : "/login"));
  }, [router]);
  return (
    <div className="grid min-h-screen place-items-center">
      <Spinner label="Loading" />
    </div>
  );
}
