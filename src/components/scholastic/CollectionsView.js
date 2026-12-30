import { useEffect, useState } from 'react';
import {
  createResourceCollection,
  deleteResourceCollection,
  listMyCollections,
  listResources,
} from '../../api/resources';

export default function CollectionsView({ onAction = () => {} }) {
  const [collections, setCollections] = useState([]);
  const [resources, setResources] = useState([]);
  const [name, setName] = useState('');
  const [selectedResourceIds, setSelectedResourceIds] = useState([]);
  const [showResourcePicker, setShowResourcePicker] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([listMyCollections(), listResources()])
      .then(([myCollections, availableResources]) => {
        if (!active) return;
        setCollections(myCollections);
        setResources(availableResources);
      })
      .catch((failure) => {
        if (active) setError(failure.message || 'Unable to load collections and resources.');
      });
    return () => { active = false; };
  }, []);

  const startCreate = (event) => {
    event.preventDefault();
    setError('');
    if (!name.trim()) return;
    if (!resources.length) {
      setError('There are no resources to add yet. Add resources to the library first.');
      return;
    }
    setSelectedResourceIds([]);
    setShowResourcePicker(true);
  };

  const toggleResource = (resourceId) => {
    setSelectedResourceIds((current) => current.includes(resourceId)
      ? current.filter((id) => id !== resourceId)
      : [...current, resourceId]);
  };

  const finishCreate = async () => {
    if (!selectedResourceIds.length) {
      setError('Select at least one resource before creating the collection.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const item = await createResourceCollection(name, selectedResourceIds);
      setCollections((current) => [item, ...current]);
      setName('');
      setSelectedResourceIds([]);
      setShowResourcePicker(false);
      onAction('Collection created with resources.');
    } catch (failure) {
      setError(failure.message || 'Unable to create collection.');
    } finally {
      setBusy(false);
    }
  };

  const removeCollection = async (collection) => {
    if (!window.confirm(`Delete the “${collection.name}” collection? This cannot be undone.`)) return;
    try {
      await deleteResourceCollection(collection.id);
      setCollections((current) => current.filter((item) => item.id !== collection.id));
      onAction('Collection deleted.');
    } catch (failure) {
      setError(failure.message || 'Unable to delete collection.');
    }
  };

  return (
    <section className="scholastic-view-container" aria-label="My collections">
      <p>Create a named folder, then choose the resources to put inside it.</p>
      <form onSubmit={startCreate} className="scholastic-filter-toolbar">
        <label htmlFor="collection-name">Collection name</label>
        <input
          id="collection-name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Biology revision"
          required
        />
        <button className="primary-action-btn" disabled={busy}>Create collection</button>
      </form>
      {error && <p role="alert" className="form-inline-error">{error}</p>}
      {!collections.length && <p className="notifications-empty">No collections yet. Create one to organize your library resources.</p>}
      {collections.map((collection) => (
        <section className="book-info-card collection-summary-row" key={collection.id}>
          <h3>{collection.name}</h3>
          <button type="button" className="outline-action-btn" onClick={() => void removeCollection(collection)}>Delete collection</button>
        </section>
      ))}

      {showResourcePicker && (
        <div className="profile-modal-backdrop" role="presentation">
          <section className="profile-editor collection-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="collection-picker-title">
            <div className="profile-editor-heading">
              <div>
                <span className="eyebrow">New collection</span>
                <h2 id="collection-picker-title">Choose resources</h2>
                <p>Select at least one resource for “{name.trim()}”.</p>
              </div>
              <button type="button" className="modal-close" aria-label="Cancel collection creation" onClick={() => setShowResourcePicker(false)}>×</button>
            </div>
            <div className="collection-resource-picker">
              {resources.map((resource) => (
                <label key={resource.id}>
                  <input type="checkbox" checked={selectedResourceIds.includes(resource.id)} onChange={() => toggleResource(resource.id)} />
                  <span>{resource.title}</span>
                  <small>{resource.type || resource.resourceType || 'Resource'}</small>
                </label>
              ))}
            </div>
            {error && <p role="alert" className="form-inline-error">{error}</p>}
            <div className="profile-editor-actions">
              <button type="button" className="outline-action-btn" disabled={busy} onClick={() => { setShowResourcePicker(false); setError(''); }}>Cancel</button>
              <button type="button" className="primary-action-btn" disabled={busy || !selectedResourceIds.length} onClick={() => void finishCreate()}>{busy ? 'Creating…' : 'Done'}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
