import { settingKeyFromLabel } from '../utils/settingsPreferences';

function SettingToggle({
  label,
  description,
  defaultChecked = true,
  preferences = {},
  onPreferenceChange = () => {},
}) {
  const settingKey = settingKeyFromLabel(label);
  const checked = preferences[settingKey] ?? defaultChecked;

  return <label className="setting-toggle-row"><span><strong>{label}</strong>{description && <small>{description}</small>}</span><input type="checkbox" checked={checked} onChange={(event) => onPreferenceChange(settingKey, event.target.checked)} /><span className="toggle-control" aria-hidden="true"><span /></span></label>;
}

export default SettingToggle;
