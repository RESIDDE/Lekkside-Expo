import React, { useState, useEffect, useRef } from 'react';
import { supabase, publicSupabase, PUBLIC_FETCH_TIMEOUT_MS } from '../lib/supabase';
import { 
  X, 
  Loader2, 
  Calendar, 
  MapPin, 
  CheckCircle2, 
  ArrowRight, 
  ArrowLeft, 
  ShieldCheck, 
  AlertCircle, 
  Check,
  Upload,
  Mail,
  Globe,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { format } from 'date-fns';
import RegistrationTicket from './RegistrationTicket';
import gsap from 'gsap';
import { useNavigate } from 'react-router-dom';

interface EventForm {
  id: string;
  event_id: string;
  name: string;
  custom_fields: any;
  is_active: boolean;
  is_default?: boolean; // May be missing in DB, handled by logic
}

interface CustomField {
  id: string;
  label: string;
  type: "text" | "textarea" | "select" | "checkbox";
  required: boolean;
  options?: string[];
  placeholder?: string;
}

const COUNTRIES_LIST = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan",
  "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi",
  "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Croatia", "Cuba", "Cyprus", "Czech Republic",
  "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia",
  "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan",
  "Kazakhstan", "Kenya", "Kiribati", "Korea, North", "Korea, South", "Kosovo", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg",
  "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar",
  "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar",
  "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "Sao Tome and Principe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria",
  "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Turkey", "Turkmenistan", "Tuvalu",
  "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe"
].sort();

const EDUCATION_LEVELS = ["O'Level", "A'level", "National Diploma", "Higher National Diploma", "B.Sc. Degree", "Masters", "PhD"];
const STUDY_LEVELS = ["Certificate", "Diploma", "B.Sc. Degree", "Masters", "PhD", "Others"];
const BUDGET_RANGES = ["< $10,000", "$10,000 - $20,000", "$20,000 - $30,000", "$30,000 - $40,000", "$40,000+"];
const FUNDING_SOURCES = ["Self-Funded", "Parent/Guardian", "Sponsor", "Education Loan"];
const START_DATES = ["Immediately", "March 2026", "May 2026", "July 2026", "September 2026", "January 2027", "May 2027", "September 2027"];
const SOURCES = ["Social Media", "Friend/Family", "Newspaper", "Radio/TV", "Email", "Web Search", "Other"];

interface RegistrationModalProps {
  event: any;
  onClose: () => void;
}

export function RegistrationModal({ event, onClose }: RegistrationModalProps) {
  const [form, setForm] = useState<EventForm | null>(null);
  const [availableForms, setAvailableForms] = useState<EventForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [formLoadError, setFormLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [allEvents, setAllEvents] = useState<{id: string, name: string}[]>([]);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    notes: ''
  });
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, any>>({});
  
  // Registration data for ticket
  const [confirmationNumber, setConfirmationNumber] = useState('');
  const [registeredGuestId, setRegisteredGuestId] = useState('');
  const [registeredAt, setRegisteredAt] = useState('');
  const [submittedCustomFields, setSubmittedCustomFields] = useState<Record<string, any>>({});

  // OTP Email verification state
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'verified' | 'error'>('idle');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  
  // Image upload state
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Check registration state
  const [isCheckingRegistration, setIsCheckingRegistration] = useState(false);
  const [checkEmail, setCheckEmail] = useState('');
  const [checkStatus, setCheckStatus] = useState<'idle' | 'checking_email' | 'sending_otp' | 'otp_sent' | 'verifying_otp' | 'verified' | 'error'>('idle');
  const [checkError, setCheckError] = useState('');
  const [checkOtp, setCheckOtp] = useState('');
  const [checkOtpError, setCheckOtpError] = useState('');
  const [isVerifyingCheckOtp, setIsVerifyingCheckOtp] = useState(false);
  const [checkResendCountdown, setCheckResendCountdown] = useState(0);
  const navigate = useNavigate();

  const handleCheckRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckError('');
    setCheckOtpError('');
    setCheckStatus('checking_email');

    try {
      // Step 1: Verify the email is registered for this event
      const { data, error } = await supabase.rpc('check_guest_registered', {
        p_event_id: event.id,
        p_email: checkEmail.trim()
      });

      if (error) throw error;
      if (!data) {
        throw new Error("No registration found for this email at this event.");
      }

      // Step 2: Send OTP to their email for verification
      setCheckStatus('sending_otp');
      const { data: otpData, error: otpError } = await supabase.functions.invoke('send-otp', {
        body: { 
          email: checkEmail.trim(), 
          formId: 'portal-signup',
          eventName: event?.name 
        }
      });

      if (otpError) throw otpError;
      if (otpData?.error) throw new Error(otpData.error);

      setCheckStatus('otp_sent');
      setCheckResendCountdown(60);
      
    } catch (err: any) {
      console.error(err);
      setCheckError(err.message);
      setCheckStatus('error');
    }
  };

  const handleVerifyCheckOtp = async (code: string) => {
    if (code.length !== 6) return;

    setIsVerifyingCheckOtp(true);
    setCheckOtpError('');

    try {
      const { data, error } = await supabase.functions.invoke('verify-otp', {
        body: { 
          email: checkEmail.trim(), 
          code,
          formId: 'portal-signup'
        }
      });

      if (error || !data?.success) {
        setCheckOtpError(error?.message || data?.error || 'Invalid or expired code. Please try again.');
        setIsVerifyingCheckOtp(false);
        return;
      }

      // Auto-login using the password from verify-otp
      if (data?.password) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: checkEmail.trim(),
          password: data.password
        });
        
        if (signInError) {
          console.error('Auto-login error after check OTP:', signInError);
          // Non-fatal — they're verified but not logged in
        }
      }

      setCheckStatus('verified');
      setIsVerifyingCheckOtp(false);
      handleClose();
      navigate(`/student-dashboard?event=${event.id}&tab=exhibition-hall`);
      
    } catch (err: any) {
      console.error('Error verifying check OTP:', err);
      setCheckOtpError('Failed to verify code. Please try again.');
      setIsVerifyingCheckOtp(false);
    }
  };

  const handleCheckOtpChange = (value: string) => {
    const cleanValue = value.replace(/[^0-9]/g, '').slice(0, 6);
    setCheckOtp(cleanValue);
    setCheckOtpError('');
    if (cleanValue.length === 6) {
      handleVerifyCheckOtp(cleanValue);
    }
  };

  const handleResendCheckOtp = async () => {
    if (checkResendCountdown > 0) return;
    setCheckOtpError('');

    try {
      const { data, error } = await supabase.functions.invoke('send-otp', {
        body: { 
          email: checkEmail.trim(), 
          formId: 'portal-signup',
          eventName: event?.name 
        }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setCheckResendCountdown(60);
    } catch (err: any) {
      console.error(err);
      setCheckOtpError(err.message || 'Failed to resend code.');
    }
  };

  const modalRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState<'top' | 'middle' | 'bottom' | 'none'>('none');

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    const canScroll = scrollHeight > clientHeight + 4;
    if (!canScroll) { setScrollState('none'); return; }
    if (scrollTop < 8) setScrollState('top');
    else if (scrollTop + clientHeight >= scrollHeight - 8) setScrollState('bottom');
    else setScrollState('middle');
  };

  // Re-evaluate scroll state whenever content changes (step change, loading etc.)
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    // Small delay to let content render
    const t = setTimeout(() => {
      handleScroll();
    }, 150);
    return () => clearTimeout(t);
  }, [submitted, loading, currentStep, isCheckingRegistration]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        alert("Image size should be less than 5MB");
        return;
      }
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const resetState = () => {
    setForm(null);
    setAvailableForms([]);
    setCurrentStep(0);
    setFormData({
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      notes: ''
    });
    setCustomFieldValues({});
    setSubmitted(false);
    setEmailStatus('idle');
    setOtpCode('');
    setOtpError('');
    setIsVerifyingOtp(false);
    setSelectedImage(null);
    setImagePreview(null);
    setIsUploadingImage(false);
    setIsCheckingRegistration(false);
    setCheckStatus('idle');
    setCheckError('');
    setCheckEmail('');
    setCheckOtp('');
    setCheckOtpError('');
    setIsVerifyingCheckOtp(false);
    setCheckResendCountdown(0);
  };

  const customFields = ((form?.custom_fields as unknown) as CustomField[]) || [];
  const isStudentRegistration = !!form?.is_default || (form?.name || '').toLowerCase().includes("student") || customFields.some(f => getStudentFieldType(f.label));

  const getStudentFieldType = (label: string) => {
    const l = label.toLowerCase();
    if (l.includes("education fair") || l.includes("which fair")) return "fair";
    if (l.includes("highest level of education") || l.includes("education level")) return "education";
    if (l.includes("preferred study country") || l.includes("country do you want to study")) return "country";
    if (l.includes("hear about us") || l.includes("source")) return "source";
    if (l.includes("level of study") || l.includes("level do you want to study")) return "study_level";
    if (l.includes("budget") || l.includes("tuition fees")) return "budget";
    if (l.includes("fund your studies") || l.includes("funding")) return "funding";
    if (l.includes("start your studies") || l.includes("plan to enroll")) return "start_date";
    return null;
  };

  useEffect(() => {
    if (event) {
      resetState();
      fetchForm();
      fetchAllEvents();
      // Animation entrance
      const ctx = gsap.context(() => {
        gsap.to(modalRef.current, {
          opacity: 1,
          duration: 0.4,
          ease: 'power2.out'
        });
        gsap.from(contentRef.current, {
          y: 50,
          opacity: 0,
          duration: 0.6,
          delay: 0.1,
          ease: 'power3.out'
        });
      });
      return () => ctx.revert();
    }
  }, [event]);

  useEffect(() => {
    if (resendCountdown > 0) {
      const timer = setTimeout(() => setResendCountdown(r => r - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCountdown]);

  useEffect(() => {
    if (checkResendCountdown > 0) {
      const timer = setTimeout(() => setCheckResendCountdown(r => r - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [checkResendCountdown]);

  // Auto-advance if Step 0 is empty for non-student forms
  useEffect(() => {
    if (form && !isStudentRegistration && currentStep === 0 && customFields.length === 0) {
      setCurrentStep(1);
    }
  }, [form, isStudentRegistration, currentStep, customFields.length]);

  async function fetchAllEvents() {
    if (!event?.id) return;
    try {
      const { data, error } = await publicSupabase
        .from('events')
        .select('id, name')
        .order('date', { ascending: false });

      if (error) throw error;
      setAllEvents(data || []);
    } catch (err) {
      console.error('Error fetching all events:', err);
    }
  }

  async function fetchForm() {
    if (!event) return;
    setLoading(true);
    setFormLoadError(false);
    try {
      const { data, error } = await publicSupabase
        .from('event_forms')
        .select('*')
        .eq('event_id', event.id)
        .eq('is_active', true)
        .order('is_default', { ascending: false } as any)
        .order('created_at', { ascending: false })
        .abortSignal(AbortSignal.timeout(PUBLIC_FETCH_TIMEOUT_MS));

      if (error) throw error;
      
      const allForms = (data as any[]) || [];
      // Filter out any university/exhibitor forms for public event registration
      const studentForms = allForms.filter(f => 
        !f.name.toLowerCase().includes('university') && 
        !f.name.toLowerCase().includes('exhibitor')
      );
      const formsToUse = studentForms.length > 0 ? studentForms : allForms;
      setAvailableForms(formsToUse);
      
      if (formsToUse.length > 0) {
        const defaultForm = formsToUse.find(f => f.is_default);
        if (defaultForm) {
          setForm(defaultForm);
        } else {
          setForm(formsToUse[0]);
        }
      }
    } catch (err) {
      console.error('Error fetching form:', err);
      setFormLoadError(true);
    } finally {
      setLoading(false);
    }
  }


  const handleNext = () => {
    if (isStudentRegistration) {
      if (currentStep === 0) {
        const stepFields = customFields.slice(0, 4);
        for (const field of stepFields) {
          if (field?.required && !customFieldValues[field.id]) {
            alert(`Please fill in: ${field.label}`);
            return;
          }
        }
      } else if (currentStep === 1) {
        const stepFields = customFields.slice(4, 8);
        for (const field of stepFields) {
          if (field?.required && !customFieldValues[field.id]) {
            alert(`Please fill in: ${field.label}`);
            return;
          }
        }
      }
    } else {
      // Non-student registration: Slide 0 might have custom fields
      if (currentStep === 0 && customFields.length > 0) {
        // Only validate the first 4 fields if it's the first step
        const stepFields = customFields.slice(0, 4);
        for (const field of stepFields) {
          if (field?.required && !customFieldValues[field.id]) {
            alert(`Please fill in: ${field.label}`);
            return;
          }
        }
      }
    }
    setCurrentStep(prev => prev + 1);
  };

  const handleBack = () => {
    setCurrentStep(prev => prev - 1);
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setFormData(prev => ({ ...prev, email: value }));
    if (emailStatus === 'verified' || emailStatus === 'sent' || emailStatus === 'error') {
      setEmailStatus('idle');
      setOtpCode('');
      setOtpError('');
    }
  };

  const sendOtp = async () => {
    const email = formData.email.trim();
    if (!email || !email.includes('@')) {
      setOtpError('Please enter a valid email address');
      return;
    }

    setEmailStatus('sending');
    setOtpError('');
    setOtpCode('');

    try {
      const { error } = await supabase.functions.invoke('send-otp', {
        body: { 
          email,
          formId: form?.id || 'portal-signup',
          eventName: event?.name 
        }
      });

      if (error) {
        console.error('Send OTP error:', error);
        setEmailStatus('error');
        setOtpError(error.message || 'Failed to send verification code');
        return;
      }

      setEmailStatus('sent');
      setResendCountdown(60);
    } catch (err: any) {
      console.error('Error sending OTP:', err);
      setEmailStatus('error');
      setOtpError('Failed to send verification code');
    }
  };

  const verifyOtp = async (code: string) => {
    if (code.length !== 6) return;

    setIsVerifyingOtp(true);
    setOtpError('');

    try {
      const { data, error } = await supabase.functions.invoke('verify-otp', {
        body: { 
          email: formData.email.trim(), 
          code,
          formId: form?.id || 'portal-signup'
        }
      });

      if (error || !data?.success) {
        console.error('Verify OTP error:', error || data?.error);
        setOtpError(error?.message || data?.error || 'Failed to verify code');
        setIsVerifyingOtp(false);
        return;
      }

      // Auto-login using the password generated by the edge function
      if (data?.password) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: formData.email.trim(),
          password: data.password
        });
        
        if (signInError) {
          console.error("Auto-login error after OTP:", signInError);
          // Non-fatal, they are verified but just not logged in.
        }
      }

      setEmailStatus('verified');
      setIsVerifyingOtp(false);
      
      // Auto-advance if this was step 0
      if (currentStep === 0 && customFields.length > 0) {
        setCurrentStep(1);
      } else {
        // Auto-submit after verification
        executeSubmission();
      }
    } catch (err: any) {
      console.error('Error verifying OTP:', err);
      setOtpError('Failed to verify code');
      setIsVerifyingOtp(false);
    }
  };

  const handleOtpChange = (value: string) => {
    const cleanValue = value.replace(/[^0-9]/g, '').slice(0, 6);
    setOtpCode(cleanValue);
    setOtpError('');
    if (cleanValue.length === 6) {
      verifyOtp(cleanValue);
    }
  };

  const handleClose = () => {
    gsap.to(modalRef.current, {
      opacity: 0,
      duration: 0.3,
      ease: 'power2.in',
      onComplete: () => {
        resetState();
        onClose();
      }
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!event || !form) return;

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      alert("Please enter your name");
      return;
    }

    if (!formData.email.trim() && !formData.phone.trim()) {
      alert("Please enter email or phone");
      return;
    }

    // Comprehensive custom field check before final submission
    for (const field of customFields) {
      if (field.required && !customFieldValues[field.id]) {
        alert(`Please fill in: ${field.label}`);
        return;
      }
    }

    if (formData.email.trim() && emailStatus !== 'verified') {
      if (emailStatus === 'idle' || emailStatus === 'error') {
        sendOtp();
      }
      return;
    }

    await executeSubmission();
  };

  const executeSubmission = async () => {
    if (!event || !form) return;
    setSubmitting(true);
    try {
      let publicUrl = '';

      if (selectedImage) {
        setIsUploadingImage(true);
        const fileExt = selectedImage.name.split('.').pop();
        const fileName = `${Math.random().toString(36).substring(2)}-${Date.now()}.${fileExt}`;
        const filePath = `attendees/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('event-images')
          .upload(filePath, selectedImage);

        if (uploadError) throw uploadError;

        const { data: { publicUrl: url } } = supabase.storage
          .from('event-images')
          .getPublicUrl(filePath);

        publicUrl = url;
        setIsUploadingImage(false);
      }

      const customFieldsData: Record<string, any> = {};
      if (publicUrl) {
        customFieldsData['Attendee Photo'] = publicUrl;
      }
      for (const fieldId in customFieldValues) {
        const field = customFields.find(f => f.id === fieldId);
        if (field) customFieldsData[field.label] = customFieldValues[fieldId];
      }

      const guestId = crypto.randomUUID();
      const registeredAtIso = new Date().toISOString();
      const confNum = `LEKK-${guestId.slice(0, 8).toUpperCase()}`;

      const registrationData = {
        id: guestId,
        event_id: event.id,
        first_name: formData.firstName.trim(),
        last_name: formData.lastName.trim(),
        email: formData.email.trim() || null,
        phone: formData.phone.trim() || null,
        notes: formData.notes.trim() || null,
        registered_via: form.id,
        custom_fields: customFieldsData,
        created_at: registeredAtIso
      };

      const { error } = await supabase
        .from('guests')
        .insert([registrationData]);

      if (error) throw error;

      if (isStudentRegistration) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const profileData = {
            full_name: `${formData.firstName.trim()} ${formData.lastName.trim()}`,
            role: 'student',
            contact_email: formData.email.trim() || null,
            contact_phone: formData.phone.trim() || null,
            custom_fields: customFieldsData,
            updated_at: new Date().toISOString()
          };
          
          await supabase
            .from('profiles')
            .update(profileData)
            .eq('user_id', session.user.id);
        }
      }

      setConfirmationNumber(confNum);
      setRegisteredGuestId(guestId);
      setRegisteredAt(registeredAtIso);
      setSubmittedCustomFields(customFieldsData);

      if (formData.email.trim()) {
        try {
          await supabase.functions.invoke('send-confirmation-ticket', {
            body: { 
              firstName: formData.firstName.trim(),
              lastName: formData.lastName.trim(),
              email: formData.email.trim(), 
              phone: formData.phone.trim() || undefined,
              eventName: event.name,
              eventDate: event.date || undefined,
              eventVenue: event.venue || undefined,
              confirmationNumber: confNum,
              customFields: customFieldsData,
              image_url: publicUrl
            }
          });
        } catch (emailErr) {
          console.error('Failed to send confirmation email:', emailErr);
        }
      }

      setSubmitted(true);
    } catch (err: any) {
      console.error('Error submitting registration:', err);
      alert('Failed: ' + (err.message || 'Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderCustomField = (field: CustomField) => {
    const studentType = getStudentFieldType(field.label);

    if (field.type === 'select') {
      let options = field.options || [];

      if (isStudentRegistration && studentType) {
        if (studentType === 'fair') options = allEvents.map(e => e.name);
        else if (studentType === 'education') options = EDUCATION_LEVELS;
        else if (studentType === 'country') options = COUNTRIES_LIST;
        else if (studentType === 'study_level') options = STUDY_LEVELS;
        else if (studentType === 'budget') options = BUDGET_RANGES;
        else if (studentType === 'funding') options = FUNDING_SOURCES;
        else if (studentType === 'start_date') options = START_DATES;
        else if (studentType === 'source') options = SOURCES;
      }

      return (
        <div key={field.id} className="space-y-2">
          <label className="text-sm font-medium text-slate-700">
            {field.label} {field.required && <span className="text-rose-500">*</span>}
          </label>
          <select
            value={customFieldValues[field.id] || ''}
            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.id]: e.target.value }))}
            required={field.required}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white"
          >
            <option value="">Select an option</option>
            {options.map((opt, i) => (
              <option key={i} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
      );
    }

    if (field.type === 'textarea') {
      return (
        <div key={field.id} className="space-y-2">
          <label className="text-sm font-medium text-slate-700">
            {field.label} {field.required && <span className="text-rose-500">*</span>}
          </label>
          <textarea
            value={customFieldValues[field.id] || ''}
            onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.id]: e.target.value }))}
            required={field.required}
            placeholder={field.placeholder || `Enter your ${field.label.toLowerCase()}...`}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white min-h-[100px]"
          />
        </div>
      );
    }

    if (field.type === 'checkbox') {
      return (
        <label key={field.id} className="flex items-center gap-3 cursor-pointer group">
          <div 
            onClick={() => setCustomFieldValues(prev => ({ ...prev, [field.id]: !prev[field.id] }))}
            className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
              customFieldValues[field.id] ? 'bg-emerald-500 border-emerald-500 shadow-lg shadow-emerald-500/20' : 'border-slate-200 bg-white group-hover:border-emerald-200'
            }`}
          >
            {customFieldValues[field.id] && <Check className="h-4 w-4 text-white" />}
          </div>
          <span className="text-sm text-slate-600 font-medium">{field.placeholder || field.label}</span>
        </label>
      );
    }

    return (
      <div key={field.id} className="space-y-2">
        <label className="text-sm font-medium text-slate-700">
          {field.label} {field.required && <span className="text-rose-500">*</span>}
        </label>
        <input
          type="text"
          value={customFieldValues[field.id] || ''}
          onChange={(e) => setCustomFieldValues(prev => ({ ...prev, [field.id]: e.target.value }))}
          required={field.required}
          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}`}
          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white"
        />
      </div>
    );
  };

  if (!event) return null;

  return (
    <>
    {/* OTP Popup Overlay */}
    {(emailStatus === 'sent') && (
      <div
        className="fixed inset-0 z-[200] flex items-center justify-center p-4"
        style={{ animation: 'fadeIn 0.2s ease-out' }}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/60 backdrop-blur-md"
          onClick={() => {
            setEmailStatus('idle');
            setOtpCode('');
            setOtpError('');
          }}
        />

        {/* Popup Card */}
        <div
          className="relative w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden"
          style={{ animation: 'slideUp 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
        >
          {/* Gradient header strip */}
          <div className="h-2 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-emerald-400" />

          {/* Close button */}
          <button
            type="button"
            onClick={() => {
              setEmailStatus('idle');
              setOtpCode('');
              setOtpError('');
            }}
            className="absolute right-4 top-5 w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 transition-colors"
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>

          <div className="p-8 space-y-6">
            {/* Icon + headline */}
            <div className="text-center space-y-3">
              <div className="w-16 h-16 mx-auto bg-emerald-50 rounded-2xl flex items-center justify-center shadow-inner">
                <ShieldCheck className="w-8 h-8 text-emerald-600" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Check Your Email</h3>
                <p className="text-sm text-gray-500 mt-1 leading-relaxed">
                  We sent a 6-digit code to<br />
                  <span className="font-semibold text-gray-800">{formData.email}</span>
                </p>
              </div>
            </div>

            {/* OTP digit input */}
            <div className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => handleOtpChange(e.target.value)}
                className={`w-full text-center text-3xl font-bold tracking-[0.5em] h-16 rounded-2xl border-2 outline-none transition-all ${
                  otpError
                    ? 'border-rose-300 bg-rose-50 text-rose-700 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
                    : 'border-emerald-200 bg-emerald-50/40 text-gray-900 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10'
                }`}
                placeholder="——————"
                autoFocus
              />

              {otpError && (
                <div className="flex items-center gap-2 text-rose-600 bg-rose-50 p-3 rounded-xl border border-rose-100">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <p className="text-xs font-medium">{otpError}</p>
                </div>
              )}

              {isVerifyingOtp && (
                <div className="flex items-center justify-center gap-2 text-emerald-600">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-xs font-medium">Verifying…</span>
                </div>
              )}
            </div>

            {/* Resend + change email */}
            <div className="flex items-center justify-between border-t border-gray-100 pt-4">
              <button
                type="button"
                disabled={resendCountdown > 0}
                onClick={sendOtp}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 disabled:text-gray-300 transition-colors"
              >
                {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : 'Resend Code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailStatus('idle');
                  setOtpCode('');
                  setOtpError('');
                }}
                className="text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors"
              >
                Change Email
              </button>
            </div>
          </div>
        </div>

        <style>{`
          @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
          @keyframes slideUp { from { opacity: 0; transform: translateY(24px) scale(0.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
        `}</style>
      </div>
    )}

    <div 
      ref={modalRef}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 opacity-0"
    >
      <div 
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
        onClick={handleClose}
      />
      
      <div 
        ref={contentRef}
        className="relative w-full max-w-2xl bg-white rounded-[2.5rem] border border-gray-100 overflow-hidden shadow-2xl flex flex-col max-h-[90vh] print:max-h-none print:overflow-visible print:bg-transparent print:border-none print:shadow-none"
      >
        {/* Scroll hint arrow */}
        {scrollState !== 'none' && !submitted && (
          <>
            {/* Gradient fade overlay hinting at more content */}
            <div
              className="absolute left-0 right-0 z-10 pointer-events-none print:hidden"
              style={{
                bottom: scrollState === 'bottom' ? 'auto' : 0,
                top: scrollState === 'bottom' ? 0 : 'auto',
                height: 80,
                background: scrollState === 'bottom'
                  ? 'linear-gradient(to bottom, rgba(255,255,255,0.95) 0%, transparent 100%)'
                  : 'linear-gradient(to top, rgba(255,255,255,0.95) 0%, transparent 100%)',
              }}
            />
            {/* Pill button — centered, prominent */}
            <button
              type="button"
              aria-label={scrollState === 'bottom' ? 'Scroll up' : 'Scroll down for more'}
              onClick={() => {
                const el = scrollContainerRef.current;
                if (!el) return;
                if (scrollState === 'bottom') {
                  el.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  el.scrollBy({ top: 220, behavior: 'smooth' });
                }
              }}
              className="absolute left-1/2 z-20 flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-white text-xs font-bold shadow-xl shadow-primary/30 hover:bg-primary/90 hover:shadow-primary/50 hover:scale-105 active:scale-95 transition-all print:hidden"
              style={{
                bottom: scrollState === 'bottom' ? 'auto' : 20,
                top: scrollState === 'bottom' ? 20 : 'auto',
                transform: 'translateX(-50%)',
                animation: 'scrollHintFadeIn 0.35s cubic-bezier(0.34,1.56,0.64,1)',
              }}
            >
              {scrollState === 'bottom' ? (
                <>
                  <ChevronUp className="h-4 w-4" style={{ animation: 'scrollHintBounceUp 1.6s ease-in-out infinite' }} />
                  Scroll up
                </>
              ) : (
                <>
                  Scroll down for more
                  <ChevronDown className="h-4 w-4" style={{ animation: 'scrollHintBounce 1.6s ease-in-out infinite' }} />
                </>
              )}
            </button>
          </>
        )}
        <style>{`
          @keyframes scrollHintFadeIn {
            from { opacity: 0; transform: translateX(-50%) scale(0.88); }
            to   { opacity: 1; transform: translateX(-50%) scale(1); }
          }
          @keyframes scrollHintBounce {
            0%, 100% { transform: translateY(0); }
            50%       { transform: translateY(3px); }
          }
          @keyframes scrollHintBounceUp {
            0%, 100% { transform: translateY(0); }
            50%       { transform: translateY(-3px); }
          }
        `}</style>
        {/* Header (Hidden when submitted) */}
        {!submitted && (
          <>
            {event.image_url && (
              <div className="relative w-full h-[200px] overflow-hidden">
                <img 
                  src={event.image_url} 
                  alt={event.name} 
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-background to-transparent" />
              </div>
            )}
            
            <div className="relative p-8 md:p-10 border-b border-gray-100 bg-white">
              <button 
                onClick={handleClose}
                className="absolute top-8 right-8 p-2 rounded-full hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-900 z-10"
              >
                <X className="h-6 w-6" />
              </button>
            
              <div className="inline-flex items-center rounded-full bg-primary/5 px-3 py-1 border border-primary/10 mb-6">
                <span className="text-[10px] font-bold tracking-widest text-primary uppercase">Registration</span>
              </div>
              
              <h2 className="text-3xl md:text-4xl font-bold font-display mb-4 leading-tight text-gray-900">
                {event.name}
              </h2>
              
              <div className="flex flex-wrap gap-6 text-sm text-gray-500">
                {event.date && (
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-primary" />
                    <span>{format(new Date(event.date), 'PPP')}</span>
                  </div>
                )}
                {event.venue && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span>{event.venue}</span>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Content */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className={`flex-1 overflow-y-auto ${submitted ? 'p-4 md:p-8' : 'p-8 md:p-10'} custom-scrollbar print:overflow-visible print:p-0 relative`}
        >
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-10 w-10 animate-spin text-primary mb-4" />
              <p className="text-muted-foreground animate-pulse tracking-widest uppercase text-[10px] font-bold">Initializing Form...</p>
            </div>
          ) : submitted ? (
            <div className="py-20 flex flex-col items-center print:py-0">
              <div className="w-full max-w-md space-y-8">
                <RegistrationTicket 
                  firstName={formData.firstName}
                  lastName={formData.lastName}
                  email={formData.email}
                  phone={formData.phone}
                  notes={formData.notes}
                  eventName={event.name}
                  eventDate={event.date || undefined}
                  eventVenue={event.venue || undefined}
                  confirmationNumber={confirmationNumber}
                  guestId={registeredGuestId}
                  registeredAt={registeredAt}
                  customFields={submittedCustomFields}
                  image_url={submittedCustomFields['Attendee Photo']}
                />
                
                {/* Email Notice & Virtual Event Access Instructions */}
                <div className="p-6 bg-gradient-to-br from-emerald-50 via-teal-50/60 to-emerald-50 rounded-3xl border border-emerald-200/80 space-y-4 text-left shadow-sm print:hidden">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 shrink-0 mt-0.5">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-gray-900 text-base">Check Your Email Inbox</h4>
                      <p className="text-xs text-gray-600 leading-relaxed mt-0.5">
                        A registration confirmation email with your ticket details has been sent to <strong>{formData.email}</strong>. Please check your inbox (and spam folder).
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-emerald-200/60 space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-900 text-xs font-bold uppercase tracking-wider">
                      <Globe className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>How to Join the Virtual Event & Access Student Portal:</span>
                    </div>
                    <ol className="text-xs text-gray-700 space-y-2 pl-1 font-medium">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-200/80 text-emerald-900 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">1</span>
                        <span>Click on <strong className="text-gray-900 font-bold">"Already registered for this event?"</strong> at the top of the event page.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-200/80 text-emerald-900 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">2</span>
                        <span>Enter your registered email address (<strong className="text-gray-900 font-bold">{formData.email}</strong>).</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-200/80 text-emerald-900 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">3</span>
                        <span>Enter the 6-digit verification code sent to your email to log in to your <strong className="text-gray-900 font-bold">Student Portal</strong>, access live chats, meetings, and the Virtual Exhibition Hall!</span>
                      </li>
                    </ol>
                  </div>
                </div>

                <div className="flex flex-col gap-4 pt-2 print:hidden">
                  <button
                    onClick={handleClose}
                    className="w-full h-14 bg-white text-gray-900 border border-gray-200 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-gray-50 transition-all active:scale-[0.98] shadow-sm"
                  >
                    Return to Event Page
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-xl mx-auto">
              {isCheckingRegistration ? (
                <div className="py-8 space-y-6">
                  <div className="text-center mb-8">
                    <h3 className="text-2xl font-bold font-display mb-2">
                      {checkStatus === 'otp_sent' || checkStatus === 'verifying_otp' ? 'Enter Verification Code' : 'Verify Registration'}
                    </h3>
                    <p className="text-muted-foreground">
                      {checkStatus === 'otp_sent' || checkStatus === 'verifying_otp' 
                        ? <>A 6-digit code has been sent to <strong>{checkEmail}</strong></>
                        : 'Enter your email to access the Event Exhibition Hall'
                      }
                    </p>
                  </div>

                  {checkStatus === 'otp_sent' || checkStatus === 'verifying_otp' ? (
                    <div className="space-y-6 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                      <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-100 space-y-4 animate-in fade-in zoom-in-95 duration-300">
                        <div className="flex items-start gap-3 mb-2">
                          <div className="p-2 bg-emerald-100 rounded-lg shrink-0 mt-0.5">
                            <ShieldCheck className="h-5 w-5 text-emerald-600" />
                          </div>
                          <div>
                            <p className="text-sm font-bold text-emerald-900">Security Verification</p>
                            <p className="text-xs text-emerald-700 font-medium mt-0.5">
                              Please check your email address (<span className="font-semibold">{checkEmail}</span>) for an OTP code.
                            </p>
                          </div>
                        </div>
                        <input
                          type="text"
                          maxLength={6}
                          value={checkOtp}
                          onChange={(e) => handleCheckOtpChange(e.target.value)}
                          className="w-full text-center text-3xl font-bold tracking-[0.5em] h-16 rounded-xl border-2 border-emerald-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-gray-900"
                          placeholder="••••••"
                          autoFocus
                        />
                        <div className="flex items-center justify-between mt-4">
                          <button
                            type="button"
                            disabled={checkResendCountdown > 0}
                            onClick={handleResendCheckOtp}
                            className="text-xs font-bold text-emerald-700 hover:text-emerald-800 disabled:text-emerald-300 transition-colors"
                          >
                            {checkResendCountdown > 0 ? `Resend in ${checkResendCountdown}s` : 'Resend Code'}
                          </button>
                          {isVerifyingCheckOtp && <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />}
                        </div>
                      </div>

                      {checkOtpError && (
                        <div className="flex items-center gap-2 text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <p className="text-xs font-medium">{checkOtpError}</p>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => { setCheckStatus('idle'); setCheckOtp(''); setCheckOtpError(''); }}
                        className="w-full text-center text-sm font-bold text-slate-500 hover:text-primary transition-colors"
                      >
                        Use a different email
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleCheckRegistration} className="space-y-6 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-slate-700">Email Address</label>
                        <input
                          type="email"
                          value={checkEmail}
                          onChange={(e) => { setCheckEmail(e.target.value); setCheckError(''); setCheckStatus('idle'); }}
                          placeholder="Enter your registered email"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                          required
                        />
                      </div>
                      {checkError && (
                        <div className="flex items-center gap-2 text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100">
                          <AlertCircle className="h-4 w-4 shrink-0" />
                          <p className="text-xs font-medium">{checkError}</p>
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={checkStatus === 'checking_email' || checkStatus === 'sending_otp'}
                        className="w-full h-12 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-70"
                      >
                        {checkStatus === 'checking_email' || checkStatus === 'sending_otp' ? (
                          <><Loader2 className="w-5 h-5 animate-spin" /> Verifying...</>
                        ) : (
                          'Send Verification Code'
                        )}
                      </button>
                    </form>
                  )}

                  <div className="text-center mt-6">
                    <button 
                      onClick={() => { setIsCheckingRegistration(false); setCheckStatus('idle'); setCheckError(''); setCheckOtp(''); setCheckOtpError(''); }}
                      className="text-primary font-bold hover:underline"
                    >
                      Wait, I need to register first
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Global "Already Registered" Button */}
                  <div className="flex justify-center md:justify-end mb-6">
                    <button
                      onClick={() => setIsCheckingRegistration(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary font-bold rounded-full text-sm hover:bg-primary/20 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Already registered for this event?
                    </button>
                  </div>

                  {!form ? (
                    formLoadError ? (
                      <div role="alert" className="py-20 text-center">
                        <AlertCircle className="w-10 h-10 text-muted-foreground/50 mx-auto mb-4" />
                        <p className="text-muted-foreground mb-6">We couldn't load the registration form. Check your connection and try again.</p>
                        <button
                          onClick={fetchForm}
                          className="text-primary font-bold hover:underline"
                        >
                          Try again
                        </button>
                      </div>
                    ) : availableForms.length === 0 ? (
                      <div className="py-20 text-center">
                        <p className="text-muted-foreground mb-6">Registration for this event is not yet available or has been closed.</p>
                        <button 
                          onClick={handleClose}
                          className="text-primary font-bold hover:underline"
                        >
                          Go back
                        </button>
                      </div>
                    ) : (
                  <div className="py-8 space-y-6">
                    <div className="text-center mb-8">
                      <h3 className="text-2xl font-bold font-display mb-2">Select Registration Type</h3>
                      <p className="text-muted-foreground mb-4">Please choose a form below</p>
                    </div>
                    
                    <div className="grid gap-4">
                      {availableForms.map(f => (
                        <button
                          key={f.id}
                          onClick={() => setForm(f)}
                          className="flex items-center justify-between p-6 rounded-2xl border border-gray-200 bg-gray-50 hover:bg-white hover:border-primary/50 hover:shadow-md transition-all group text-left w-full"
                        >
                          <div>
                            <h4 className="font-bold text-lg text-gray-900 group-hover:text-primary transition-colors">{f.name}</h4>
                            <p className="text-sm text-gray-500 mt-1">Register as {f.name}</p>
                          </div>
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:bg-primary transition-all flex-shrink-0">
                            <ArrowRight className="w-5 h-5 text-primary group-hover:text-primary-foreground transition-colors" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <form onSubmit={handleSubmit} className="space-y-8">
                  {availableForms.length > 1 && (
                    <button 
                      type="button" 
                      onClick={() => {
                        setForm(null);
                        setFormData({ firstName: '', lastName: '', email: '', phone: '', notes: '' });
                        setCustomFieldValues({});
                        setEmailStatus('idle');
                        setOtpCode('');
                        setCurrentStep(0);
                      }}
                      className="text-sm text-muted-foreground hover:text-primary flex items-center gap-2 mb-6 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Back to Form Selection
                    </button>
                  )}

                  {isStudentRegistration && (
                    <div className="flex items-center justify-between mb-10 px-2">
                      {[0, 1, 2].map((step) => (
                        <div key={step} className="flex items-center flex-1 last:flex-0">
                          <div className={`flex items-center justify-center w-10 h-10 rounded-full border-2 transition-all duration-300 ${
                            currentStep === step 
                              ? 'bg-primary border-primary text-white scale-110 shadow-lg shadow-primary/20' 
                              : currentStep > step
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'bg-white border-gray-200 text-gray-400'
                          }`}>
                            {currentStep > step ? <Check className="h-5 w-5" /> : step + 1}
                          </div>
                          {step < 2 && (
                            <div className={`flex-1 h-1 mx-4 rounded-full transition-all duration-300 ${
                              currentStep > step ? 'bg-emerald-500' : 'bg-gray-100'
                            }`} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-6">
                    {/* Step 0: Initial Custom Fields */}
                    {currentStep === 0 && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="text-center mb-8">
                          <h3 className="text-lg font-bold text-gray-900">Registration Preferences</h3>
                          <p className="text-sm text-gray-500">Please provide your initial details</p>
                        </div>
                        <div className="space-y-6 pt-4">
                          {customFields.slice(0, 4).map(renderCustomField)}
                        </div>
                      </div>
                    )}

                    {/* Step 1: Second Batch of Custom Fields */}
                    {isStudentRegistration && currentStep === 1 && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="text-center mb-8">
                          <h3 className="text-lg font-bold text-gray-900">Educational Plans</h3>
                          <p className="text-sm text-gray-500">Help us understand your academic goals</p>
                        </div>
                        {customFields.slice(4, 8).map(renderCustomField)}
                      </div>
                    )}

                    {/* Step 2: Personal Information + Final Fields */}
                    {((isStudentRegistration && currentStep === 2) || (!isStudentRegistration && currentStep === 1)) && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                        <div className="text-center mb-8">
                          <h3 className="text-lg font-bold text-gray-900">Identity & Contact</h3>
                          <p className="text-sm text-gray-500">Final step! Secure your registration</p>
                        </div>

                        {/* Image Upload */}
                        <div className="space-y-4 mb-8">
                          <label className="text-sm font-medium text-slate-700 block text-center">Profile Photo</label>
                          <div className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-6 transition-all group relative overflow-hidden max-w-[200px] mx-auto ${
                            imagePreview ? 'border-primary bg-white' : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                          }`}>
                            {imagePreview ? (
                              <div className="relative w-32 h-32 rounded-full overflow-hidden border-4 border-white shadow-lg">
                                <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedImage(null);
                                    setImagePreview(null);
                                  }}
                                  className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                                >
                                  <X className="w-8 h-8 text-white" />
                                </button>
                              </div>
                            ) : (
                              <label className="flex flex-col items-center justify-center cursor-pointer w-full text-center">
                                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                                  <Upload className="w-6 h-6 text-primary" />
                                </div>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-900">Upload Photo</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={handleImageChange}
                                  />
                              </label>
                            )}
                            {isUploadingImage && (
                              <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
                                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                              </div>
                            )}
                          </div>
                          <p className="text-[10px] text-center text-slate-500 uppercase tracking-widest font-bold">Attendee's face must be clearly visible</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">First Name <span className="text-rose-500">*</span></label>
                            <input
                              type="text"
                              required
                              value={formData.firstName}
                              onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
                              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white text-gray-900"
                              placeholder="John"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700">Last Name <span className="text-rose-500">*</span></label>
                            <input
                              type="text"
                              required
                              value={formData.lastName}
                              onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
                              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white text-gray-900"
                              placeholder="Doe"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium text-slate-700">Phone Number <span className="text-rose-500">*</span></label>
                          <input
                            type="tel"
                            required
                            value={formData.phone}
                            onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white text-gray-900"
                            placeholder="+234 800 000 0000"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium text-slate-700">Email Address <span className="text-rose-500">*</span></label>
                          <div className="relative group">
                            <input
                              type="email"
                              required
                              value={formData.email}
                              onChange={handleEmailChange}
                              disabled={emailStatus === 'verified' || emailStatus === 'sending'}
                              className={`w-full px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 transition-all pr-32 ${
                                emailStatus === 'verified' 
                                  ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' 
                                  : 'bg-white border-slate-200 focus:ring-emerald-500/20 focus:border-emerald-500 text-gray-900'
                              }`}
                              placeholder="john@example.com"
                            />
                            
                            {emailStatus === 'sending' && (
                              <div className="absolute right-4 top-3.5">
                                <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
                              </div>
                            )}
                            
                            {emailStatus === 'verified' && (
                              <div className="absolute right-4 top-3.5 flex items-center gap-2">
                                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-tighter">Verified</span>
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              </div>
                            )}
                          </div>
                        </div>



                        {/* Remaining Custom Fields for Student (8+) */}
                        {isStudentRegistration && customFields.slice(8).map(renderCustomField)}
                        
                        {/* Remaining Custom Fields for Non-Student (4+) */}
                        {!isStudentRegistration && customFields.slice(4).map(renderCustomField)}
                        
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-slate-700">Additional Notes</label>
                          <textarea
                            value={formData.notes}
                            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all bg-white min-h-[120px] text-gray-900"
                            placeholder="Tell us anything else you'd like us to know..."
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="pt-8 border-t border-gray-100 flex items-center justify-between gap-4">
                    {currentStep > 0 && (
                      <button
                        type="button"
                        onClick={handleBack}
                        className="px-8 h-14 bg-white text-gray-900 border border-gray-100 rounded-2xl font-bold hover:bg-gray-50 transition-all active:scale-[0.98]"
                      >
                        Back
                      </button>
                    )}
                    
                    {((isStudentRegistration && currentStep < 2) || (!isStudentRegistration && (currentStep === 0 && customFields.length > 4))) ? (
                      <button
                        type="button"
                        onClick={handleNext}
                        className="flex-1 h-14 bg-primary text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-50"
                      >
                        Continue
                        <ArrowRight className="h-5 w-5" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 h-14 bg-primary text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-primary/90 transition-all shadow-lg hover:shadow-xl active:scale-[0.98] disabled:opacity-50"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="h-5 w-5 animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            Complete Registration
                            <ArrowRight className="h-5 w-5" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </form>
              )}
              </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  </>);
}
