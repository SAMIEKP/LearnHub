import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { renderAsync as renderDocx } from "docx-preview";
import { IconArrowsMaximize, IconPlayerPause, IconPlayerPlay, IconVolume, IconVolumeOff } from "@tabler/icons-react";

pdfjs.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL || ""}/pdf.worker.min.mjs`;

export default function ResourceFilePreview({ resource }) {
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState("");
  const [videoError, setVideoError] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoVolume, setVideoVolume] = useState(1);
  const docxRef = useRef(null);
  const videoRef = useRef(null);
  const videoStageRef = useRef(null);
  const fileType = (resource.fileType || "").toLowerCase();
  const fileName = (resource.fileName || "").toLowerCase();
  const isVideo = fileType.startsWith("video/") || /\.(mp4|webm|mov|m4v|ogv)$/.test(fileName);
  const isPdf = fileType === "application/pdf" || fileName.endsWith(".pdf");
  const isDocx = fileType.includes("wordprocessingml") || fileName.endsWith(".docx");

  useEffect(() => {
    const container = docxRef.current;
    if (!isDocx || !container) return undefined;
    let active = true;
    fetch(resource.previewUrl)
      .then((response) => {
        if (!response.ok) throw new Error("Unable to read this Word document.");
        return response.arrayBuffer();
      })
      .then((buffer) => active && container && renderDocx(buffer, container))
      .catch((previewError) => active && setError(previewError.message || "Unable to display this document."));
    return () => {
      active = false;
      container?.replaceChildren();
    };
  }, [isDocx, resource.previewUrl]);

  if (isVideo) {
    const inferredVideoType = /\.(mp4|m4v)$/.test(fileName)
      ? "video/mp4"
      : fileName.endsWith(".webm")
        ? "video/webm"
        : fileName.endsWith(".ogv")
          ? "video/ogg"
          : fileName.endsWith(".mov")
            ? "video/quicktime"
            : "";
    const formatTime = (seconds) => {
      if (!Number.isFinite(seconds)) return "0:00";
      const minutes = Math.floor(seconds / 60);
      const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
      return `${minutes}:${remainder}`;
    };
    const togglePlayback = () => {
      if (!videoRef.current) return;
      if (videoRef.current.paused) void videoRef.current.play().catch(() => setVideoError(true));
      else videoRef.current.pause();
    };
    const updateVolume = (value) => {
      const nextVolume = Number(value);
      setVideoVolume(nextVolume);
      if (videoRef.current) videoRef.current.volume = nextVolume;
    };
    const toggleFullscreen = () => {
      if (!videoStageRef.current) return;
      if (document.fullscreenElement) void document.exitFullscreen();
      else void videoStageRef.current.requestFullscreen?.();
    };
    return <div className="resource-video-player" ref={videoStageRef}>
      <div className="resource-video-screen">
        <video
          ref={videoRef}
          className="resource-preview-media"
          playsInline
          onClick={togglePlayback}
          onPlay={() => setVideoPlaying(true)}
          onPause={() => setVideoPlaying(false)}
          onTimeUpdate={(event) => setVideoTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => setVideoDuration(event.currentTarget.duration)}
          onDurationChange={(event) => setVideoDuration(event.currentTarget.duration)}
          onError={() => setVideoError(true)}
        >
          <source src={resource.previewUrl} type={fileType.startsWith("video/") && fileType !== "video/x-matroska" ? fileType : inferredVideoType || undefined} />
          Your browser cannot play this video format.
        </video>
        {!videoPlaying && !videoError && <button type="button" className="resource-video-big-play" aria-label="Play video" onClick={togglePlayback}><IconPlayerPlay size={36} fill="currentColor" /></button>}
      </div>
      <div className="resource-video-controls" aria-label="Video controls">
        <input className="resource-video-seek" aria-label="Seek video" type="range" min="0" max={videoDuration || 0} step="0.1" value={Math.min(videoTime, videoDuration || 0)} onChange={(event) => { if (videoRef.current) videoRef.current.currentTime = Number(event.target.value); }} style={{ "--video-progress": `${videoDuration ? (videoTime / videoDuration) * 100 : 0}%` }} />
        <div className="resource-video-control-row">
          <button type="button" className="resource-video-control-button" aria-label={videoPlaying ? "Pause video" : "Play video"} onClick={togglePlayback}>{videoPlaying ? <IconPlayerPause size={20} /> : <IconPlayerPlay size={20} />}</button>
          <span className="resource-video-time">{formatTime(videoTime)} <span>/</span> {formatTime(videoDuration)}</span>
          <div className="resource-video-volume">
            <button type="button" className="resource-video-control-button" aria-label={videoVolume ? "Mute video" : "Unmute video"} onClick={() => updateVolume(videoVolume ? 0 : 1)}>{videoVolume ? <IconVolume size={19} /> : <IconVolumeOff size={19} />}</button>
            <input aria-label="Video volume" type="range" min="0" max="1" step="0.05" value={videoVolume} onChange={(event) => updateVolume(event.target.value)} />
          </div>
          <button type="button" className="resource-video-control-button resource-video-fullscreen" aria-label="Full screen" onClick={toggleFullscreen}><IconArrowsMaximize size={19} /></button>
        </div>
      </div>
      {videoError && <p className="resource-preview-fallback" role="alert">This browser could not decode the uploaded video. <a href={resource.previewUrl} download={resource.fileName}>Download the video</a> to play it in a compatible player.</p>}
    </div>;
  }

  if (isPdf) {
    return <div className="resource-preview-document">
      <Document
        file={resource.previewUrl}
        onLoadSuccess={({ numPages }) => { setPageCount(numPages); setError(""); }}
        onLoadError={(loadError) => setError(loadError.message || "Unable to display this PDF.")}
        loading={<p role="status">Loading document…</p>}
      >
        {Array.from({ length: pageCount }, (_, index) => <Page key={index + 1} pageNumber={index + 1} width={850} renderTextLayer={false} renderAnnotationLayer={false} />)}
      </Document>
      {error && <p role="alert">{error}</p>}
    </div>;
  }

  if (isDocx) {
    return <div className="resource-preview-document resource-preview-docx">
      <div ref={docxRef} />
      {error && <p role="alert">{error}</p>}
    </div>;
  }

  return <div className="resource-preview-document">
    <iframe className="resource-preview-frame" src={resource.previewUrl} title={`Preview of ${resource.title}`} />
    <p className="resource-preview-fallback">If this format is not displayed by your browser, <a href={resource.previewUrl} download={resource.fileName}>download the document</a> to view it.</p>
  </div>;
}
