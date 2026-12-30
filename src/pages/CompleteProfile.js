import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconBook, IconUser, IconSchool, IconPhone, IconBuilding, IconArrowRight, IconX } from '@tabler/icons-react';
import { useAppStore } from '../store/useAppStore';
import { saveLocalProfile } from '../auth/localAuth';
import { updateMyProfile } from '../api/profile';
import { hasRole } from '../utils/roles';
import './Auth.css';

export default function CompleteProfile() {
  const navigate = useNavigate();
  const { user, showAction, updateUser } = useAppStore();
  const isTeacher = hasRole(user, 'Teacher');
  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [formData, setFormData] = useState({
    school: user?.school === 'Not specified' ? '' : user?.school || '',
    form: user?.form === 'Not specified' ? '' : user?.form || '',
    department: user?.department === 'Not specified' ? '' : user?.department || '',
    registrationNumber: user?.registrationNumber || '',
    staffNumber: user?.staffNumber || '',
    phone: user?.phone || '',
  });

  const [selectedSubjects, setSelectedSubjects] = useState(() => (
    typeof user?.subjects === 'string'
      ? user.subjects.split(',').map((subject) => subject.trim()).filter(Boolean)
      : Array.isArray(user?.subjects) ? user.subjects : []
  ));

  const subjects = [
    'Mathematics',
    'Biology',
    'Chemistry',
    'Physics',
    'English',
    'Chichewa',
    'Geography',
    'History',
    'Agriculture',
    'Computer Studies',
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback('');
    if (isTeacher && selectedSubjects.length === 0) {
      setFeedback('Select at least one subject you teach.');
      return;
    }
    setIsLoading(true);

    const updatedProfile = {
      ...user,
      school: formData.school || 'Not specified',
      ...(isTeacher
        ? {
          department: formData.department || 'Not specified',
          staffNumber: formData.staffNumber || '',
        }
        : {
          form: formData.form || 'Not specified',
          registrationNumber: formData.registrationNumber || '',
        }),
      phone: formData.phone || '',
      subjects: selectedSubjects.join(', '),
    };

    try {
      const savedProfile = await updateMyProfile({
        school: updatedProfile.school,
        form: updatedProfile.form,
        department: updatedProfile.department,
        registrationNumber: updatedProfile.registrationNumber,
        staffNumber: updatedProfile.staffNumber,
        phone: updatedProfile.phone,
        subjects: updatedProfile.subjects,
      });
      if (user?.id) saveLocalProfile(user.id, savedProfile);
      updateUser(savedProfile);
      showAction('Profile completed successfully!');
      setIsLoading(false);
      navigate('/');
    } catch (error) {
      console.error('Unable to save the LearnHub profile:', error);
      setFeedback('Unable to save your profile right now. Please try again.');
      setIsLoading(false);
    }
  };

  const handleSkip = () => {
    showAction('You can complete your profile later in Settings.');
    navigate('/');
  };

  const toggleSubject = (subject) => {
    setSelectedSubjects(prev =>
      prev.includes(subject)
        ? prev.filter(s => s !== subject)
        : [...prev, subject]
    );
  };

  const handleChange = (e) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };

  return (
    <div className="auth-page auth-profile-page">
      <div className="auth-container profile-container">
        <div className="auth-header">
          <div className="auth-logo">
            <IconUser size={32} />
          </div>
          <h1>{isTeacher ? 'Complete your Teacher profile' : 'Complete your Student profile'}</h1>
          <p>{isTeacher
            ? 'Tell students about your school, department, and teaching subjects.'
            : 'Tell us your school, class, and learning interests.'}</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {feedback && <p className="auth-feedback" role="alert">{feedback}</p>}
          <div className="form-group">
            <label htmlFor="school">School <span aria-hidden="true">*</span></label>
            <div className="input-wrapper">
              <IconSchool size={18} className="input-icon" />
              <input
                id="school"
                name="school"
                type="text"
                placeholder="School name"
                value={formData.school}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          {isTeacher ? (
            <>
              <div className="form-group">
                <label htmlFor="department">Teaching department <span aria-hidden="true">*</span></label>
                <div className="input-wrapper">
                  <IconBuilding size={18} className="input-icon" />
                  <input
                    id="department"
                    name="department"
                    type="text"
                    placeholder="Sciences & Technology"
                    value={formData.department}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="staffNumber">Teacher / staff number (optional)</label>
                <div className="input-wrapper">
                  <IconUser size={18} className="input-icon" />
                  <input
                    id="staffNumber"
                    name="staffNumber"
                    type="text"
                    placeholder="Staff number"
                    value={formData.staffNumber}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="form-group">
                <label htmlFor="form">Class / Form <span aria-hidden="true">*</span></label>
                <div className="input-wrapper">
                  <IconBook size={18} className="input-icon" />
                  <select
                    id="form"
                    name="form"
                    value={formData.form}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select your form</option>
                    <option value="Form 1">Form 1</option>
                    <option value="Form 2">Form 2</option>
                    <option value="Form 3">Form 3</option>
                    <option value="Form 4">Form 4</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="registrationNumber">Student registration number (optional)</label>
                <div className="input-wrapper">
                  <IconUser size={18} className="input-icon" />
                  <input
                    id="registrationNumber"
                    name="registrationNumber"
                    type="text"
                    placeholder="Registration number"
                    value={formData.registrationNumber}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </>
          )}

          <div className="form-group">
            <label htmlFor="phone">Phone number <span aria-hidden="true">*</span></label>
            <div className="input-wrapper">
              <IconPhone size={18} className="input-icon" />
              <input
                id="phone"
                name="phone"
                type="tel"
                placeholder="+265 888 204 118"
                value={formData.phone}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-group full-width">
            <label>{isTeacher ? 'Subjects you teach *' : 'Subjects of interest (optional)'}</label>
            <div className="subjects-grid">
              {subjects.map((subject) => (
                <button
                  key={subject}
                  type="button"
                  className={`subject-chip ${selectedSubjects.includes(subject) ? 'active' : ''}`}
                  onClick={() => toggleSubject(subject)}
                >
                  {subject}
                  {selectedSubjects.includes(subject) && <IconX size={14} />}
                </button>
              ))}
            </div>
          </div>

          <div className="auth-buttons">
            <button
              type="button"
              className="auth-button secondary"
              onClick={handleSkip}
            >
              Skip for now
            </button>
            <button type="submit" className="auth-button primary" disabled={isLoading}>
              {isLoading ? 'Saving...' : isTeacher ? 'Complete Teacher profile' : 'Complete Student profile'}
              {!isLoading && <IconArrowRight size={18} />}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
