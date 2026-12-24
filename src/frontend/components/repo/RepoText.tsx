"use client";

import React, { useMemo } from "react";
import { useGetProjectsQuery } from "@/frontend/api/services/projects-api";
import { useAppActions } from "@/frontend/store/hooks";
import { findTicketKeys } from "@/shared/repos";
import { cn } from "@/shared/utils";

/** Text in which the keys of our tickets open that ticket. */
export function TicketText({ children }: { children: string }) {
  const { openTicket } = useAppActions();
  const { data: projects = [] } = useGetProjectsQuery({ compact: true });
  // "UTF-8" looks like a key too
  const keys = findTicketKeys(children).filter((key) => projects.some((p) => key.startsWith(`${p.key}-`)));
  if (keys.length === 0) return <>{children}</>;
  return (
    <>
      {children.split(new RegExp(`\\b(${keys.join("|")})\\b`)).map((part, i) =>
        i % 2 === 1 ? (
          <button key={i} type="button" onClick={() => openTicket(part)} className="relative z-[1] font-semibold text-[#1a6fbe] hover:underline dark:text-[#6face0]">
            {part}
          </button>
        ) : (
          part
        )
      )}
    </>
  );
}

/**
 * HTML that GitHub made from Markdown. GitHub removes anything unsafe; this checks again,
 * and points relative links and pictures at the file they mean.
 */
export function GithubHtml({ html, base, className }: { html: string; base?: { repo: string; ref: string; path: string }; className?: string }) {
  const { repo, ref, path } = base ?? {};
  const safe = useMemo(() => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("script, style, iframe, object, embed, form, link, meta, base").forEach((el) => el.remove());
    doc.querySelectorAll("*").forEach((el) => {
      for (const { name, value } of Array.from(el.attributes)) {
        if (/^on/i.test(name) || (/^(href|src|xlink:href|action|formaction)$/i.test(name) && /^\s*(javascript|vbscript|data):/i.test(value))) {
          el.removeAttribute(name);
        }
      }
    });
    if (repo && ref !== undefined) {
      const folder = `${ref}/${path ?? ""}`.replace(/[^/]*$/, "");
      const resolve = (url: string, root: string) =>
        /^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(url) ? url : new URL(url.replace(/^\//, ""), `${root}/${url.startsWith("/") ? `${ref}/` : folder}`).href;
      doc.querySelectorAll("a[href]").forEach((a) => a.setAttribute("href", resolve(a.getAttribute("href")!, `https://github.com/${repo}/blob`)));
      doc.querySelectorAll("img[src]").forEach((img) => img.setAttribute("src", resolve(img.getAttribute("src")!, `https://raw.githubusercontent.com/${repo}`)));
    }
    doc.querySelectorAll("a[href]").forEach((a) => {
      if (a.getAttribute("href")!.startsWith("#")) return;
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noreferrer");
    });
    return doc.body.innerHTML;
  }, [html, repo, ref, path]);
  return <div className={cn("github-html", className)} dangerouslySetInnerHTML={{ __html: safe }} />;
}
