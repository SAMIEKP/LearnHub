import { useCallback, useEffect, useState } from 'react';
import { deleteResource, listMyResources, updateResource } from '../api/resources';

const editableFields = ['title', 'description', 'subject', 'author', 'board', 'year', 'duration'];

export default function ResourceManagementPanel({ onAction = () => {} }) {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const refresh = useCallback(async () => {
    try {
      const resources = await listMyResources();
      setItems(resources);
      setDrafts(Object.fromEntries(resources.map((resource) => [resource.id, Object.fromEntries(editableFields.map((field) => [field, resource[field] ?? '']))])));
      setError('');
    } catch (loadError) { setError(loadError.message || 'Unable to load resource inventory.'); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const save = async (resource) => {
    setBusyId(resource.id);
    try {
      const updated = await updateResource(resource.id, drafts[resource.id]);
      setItems((current) => current.map((item) => item.id === resource.id ? updated : item));
      onAction('Resource details saved.');
    } catch (saveError) { setError(saveError.message || 'Unable to save resource changes.'); }
    finally { setBusyId(''); }
  };
  const remove = async (resource) => {
    if (!window.confirm(`Delete “${resource.title}”? This also removes it from the shared repository.`)) return;
    setBusyId(resource.id);
    try {
      await deleteResource(resource.id);
      setItems((current) => current.filter((item) => item.id !== resource.id));
      onAction('Resource deleted.');
    } catch (deleteError) { setError(deleteError.message || 'Unable to delete this resource.'); }
    finally { setBusyId(''); }
  };

  return <section className="book-info-card resource-inventory-panel" aria-label="Resource inventory">
    <span className="eyebrow">Resource inventory</span><h2>Manage submissions</h2>
    <p>Edit resource details or remove a resource from Learn Hub.</p>
    {error && <p className="form-inline-error" role="alert">{error}</p>}
    {!items.length ? <p className="notifications-empty">No shared resources in your inventory yet.</p> : items.map((resource) => <form className="profile-activity-item" key={resource.id} onSubmit={(event) => { event.preventDefault(); void save(resource); }}>
      <div className="panel-heading"><div><h3>{resource.title}</h3><small>{resource.reviewStatus === 'pending' ? 'Pending review' : resource.reviewStatus === 'rejected' ? 'Rejected' : 'Published'} · {resource.fileName}</small></div></div>
      {editableFields.filter((field) => !(resource.resourceType === 'book' && field === 'board')).map((field) => <label className="profile-field" key={field}>{field === 'year' ? 'Year' : field[0].toUpperCase() + field.slice(1)}{field === 'description' ? <textarea value={drafts[resource.id]?.[field] || ''} maxLength={5000} onChange={(event) => setDrafts((current) => ({ ...current, [resource.id]: { ...current[resource.id], [field]: event.target.value } }))} /> : <input value={drafts[resource.id]?.[field] || ''} maxLength={field === 'title' ? 200 : 150} onChange={(event) => setDrafts((current) => ({ ...current, [resource.id]: { ...current[resource.id], [field]: event.target.value } }))} />}</label>)}
      <div className="profile-editor-actions"><button className="primary-button" type="submit" disabled={busyId === resource.id}>{busyId === resource.id ? 'Saving…' : 'Save changes'}</button><button className="outline-button" type="button" disabled={busyId === resource.id} onClick={() => void remove(resource)}>Delete resource</button></div>
    </form>)}
  </section>;
}
