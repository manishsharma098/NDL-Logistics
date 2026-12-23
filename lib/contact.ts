/** Public help contacts. */
export const contact = {
  name: "Manish",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "manish.cloveode@gmail.com",
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || "918628090444",
  displayPhone: "+91 86280 90444",
  facebook: process.env.NEXT_PUBLIC_CONTACT_FACEBOOK || "https://www.facebook.com/",
  instagram: process.env.NEXT_PUBLIC_CONTACT_INSTAGRAM || "https://www.instagram.com/",
};

function indiaHour(date: Date) {
  const hour = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  }).format(date);
  return Number(hour);
}

export function greetingFor(date: Date) {
  const hour = indiaHour(date);
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 21) return "Good evening";
  return "Good night";
}

export function whatsappMessage(date?: Date) {
  const greeting = date ? greetingFor(date) : "Hello";
  return `${greeting} Manish,\n\nI hope you are doing well. I am reaching out to NDL Logistics for help.\n\nPlease let me know how you can assist me. Thank you.`;
}

export function mailHref(date?: Date) {
  return `mailto:${contact.email}?subject=${encodeURIComponent("Message for Manish · NDL Logistics")}&body=${encodeURIComponent(whatsappMessage(date))}`;
}

export function whatsappHref(date?: Date) {
  return `https://api.whatsapp.com/send?phone=${contact.phone}&text=${encodeURIComponent(whatsappMessage(date))}`;
}

export function telegramHref() {
  return `https://t.me/+${contact.phone}`;
}

export function callHref() {
  return `tel:+${contact.phone}`;
}

export function contactActions(date?: Date) {
  const actions = [
    { name: "WhatsApp", href: whatsappHref(date), hint: `Chat with ${contact.name}` },
    { name: "Telegram", href: telegramHref(), hint: `Message ${contact.name}` },
    { name: "Facebook", href: contact.facebook, hint: "Open Facebook" },
    { name: "Instagram", href: contact.instagram, hint: "Open Instagram" },
    { name: "Email", href: mailHref(date), hint: contact.email },
    { name: "Call", href: callHref(), hint: contact.displayPhone },
  ];
  return actions;
}

export function socialActions(date?: Date) {
  return contactActions(date).filter((action) => action.name !== "Call");
}
