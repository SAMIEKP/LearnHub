export function rankResource(resource, query) {
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, " ").trim();
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  if (!terms.length) return 1;
  const title = resource.title || "";
  const requestedForm = normalizedQuery.match(/\bform\s*[1-4]\b/)?.[0]?.replace(/\s+/g, " ");
  const resourceForm = (resource.form || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (requestedForm && resourceForm !== requestedForm) return 0;
  const searchableFields = [
    title,
    resource.description,
    resource.subject,
    resource.topic,
    resource.tags,
    resource.form,
    resource.type,
    resource.author,
    resource.fileName,
    resource.fileType,
    resource.format,
    resource.meta,
    resource.extracted_text,
  ];
  const haystack = searchableFields.flat().filter(Boolean).join(" ").toLowerCase();
  const titleText = title.toLowerCase();
  const termScore = terms.reduce(
    (score, term) =>
      score +
       (haystack.includes(term)
         ? titleText.includes(term)
          ? 4
          : 1
        : 0),
    0,
  );
  return termScore + (requestedForm ? 8 : 0);
}
