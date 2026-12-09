"use client";

import { useState } from "react";
import { embedUrl, thumbnailUrl, watchUrl } from "@/lib/youtube";
import { useI18n } from "./I18nProvider";

/**
 * Click-to-load YouTube player. Nothing is requested from YouTube's player until the visitor
 * presses play; before that only a lazy thumbnail is shown. `id` must come from `parseYouTubeId`.
 */
export default function YouTubeEmbed({ id, name }: { id: string; name: string }) {
  const { t: tr } = useI18n();
  const [playing, setPlaying] = useState(false);
  const [noThumb, setNoThumb] = useState(false);
  const title = tr("video.title", { name });

  return (
    <figure className="yt">
      <div className="yt-frame">
        {playing ? (
          <iframe
            src={embedUrl(id, true)}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        ) : (
          <button type="button" className="yt-play" onClick={() => setPlaying(true)} aria-label={tr("video.play", { name })}>
            {!noThumb && (
              // Plain <img>: a remote YouTube thumbnail, loaded lazily and without a referrer.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailUrl(id)}
                alt=""
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setNoThumb(true)}
              />
            )}
            <span className="yt-icon" aria-hidden="true">▶</span>
          </button>
        )}
      </div>
      <figcaption className="yt-cap">
        <span>{tr("video.privacy")}</span>{" "}
        <a href={watchUrl(id)} target="_blank" rel="noopener noreferrer">
          {tr("video.watchOnYoutube")} <span aria-hidden="true">↗</span>
          <span className="sr">{tr("common.newTab")}</span>
        </a>
      </figcaption>
    </figure>
  );
}
