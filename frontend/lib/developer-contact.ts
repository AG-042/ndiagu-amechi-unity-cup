const introduction = "Hi Chiagozie, I found your work through the Ndiagu Amechi Unity Cup website and would like to discuss a software engineering opportunity.";
const subject = "Software engineering opportunity via NAUC";

export function developerContactLinks(email?: string, whatsapp?: string) {
  const validEmail = email?.trim();
  const digits = whatsapp?.replace(/[\s+()-]/g, "");
  if (!validEmail || !/^[\w.!#$%&'*+/=?^\x60{|}~-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(validEmail) || !digits || !/^[1-9]\d{7,14}$/.test(digits)) return null;
  return {
    email: `mailto:${validEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(introduction)}`,
    whatsapp: `https://wa.me/${digits}?text=${encodeURIComponent(introduction)}`,
  };
}
