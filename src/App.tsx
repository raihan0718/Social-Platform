import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./lib/supabase";
import brandLogo from "../assets/brand/MS-NOBG.webp";
import matchIcon from "../assets/icons/Mutual-Match.webp";
import loginStreakIcon from "../assets/icons/Login-Streak.webp";
import chatStreakIcon from "../assets/icons/Chat-Streak.webp";
import xpIcon from "../assets/icons/exp.webp";
import levelIcon from "../assets/icons/Level.webp";
import achievementIcon from "../assets/icons/Achievement.webp";
import {
  ArrowLeft, Bell, Bookmark, Check, CheckCheck, Copy, Pencil, Trash2, AlertTriangle, ChevronDown, ChevronRight, Compass, Flame, ShoppingBag, Coins,
  Heart, ImagePlus, MessageCircle, MoreHorizontal, Plus, Search, Send, Settings, Flag, Ban,
  SlidersHorizontal, Sparkles, X, Zap, Users, Hash, Clock3, Globe2, ShieldCheck
} from "lucide-react";

type Tab = "Home" | "Discover" | "Messages" | "Activity" | "Profile";
type Category = "Friends" | "Family" | "Group" | "Soulmate" | "Open Talk" | "Creative";
type Gender = "Man" | "Woman" | "Non-binary" | "Prefer not to say";
const genders: Gender[] = ["Man", "Woman", "Non-binary", "Prefer not to say"];

const categories: Category[] = ["Friends", "Family", "Group", "Soulmate", "Open Talk", "Creative"];
const people = [
  { name: "Aster", handle: "@asterwrites", age: "16–17", bio: "building little worlds, one paragraph at a time. usually around for fantasy & slice of life.", tags: ["Fantasy", "Long-form", "English"], initials: "A", color: "lavender", mutuals: 8, gender: "Man", categories: ["Friends", "Creative", "Soulmate"] },
  { name: "Nara", handle: "@nararchive", age: "16–17", bio: "looking for creative friends to brainstorm characters, plots, and worldbuilding.", tags: ["Worldbuilding", "OC", "Bahasa"], initials: "N", color: "rose", mutuals: 12, gender: "Woman", categories: ["Friends", "Family", "Open Talk"] },
  { name: "Kai", handle: "@kaipages", age: "16–17", bio: "casual writer. open to group projects, prompts, and sharing ideas.", tags: ["Modern AU", "Group RP", "Casual"], initials: "K", color: "blue", mutuals: 5, gender: "Non-binary", categories: ["Group", "Creative", "Open Talk"] },
];
const feed = [
  { name: "Mika", handle: "@mikamakes", time: "12 min", type: "LOOKING FOR", title: "Looking for worldbuilding friends", body: "I’m putting together a small fantasy setting and would love to meet people who enjoy building lore, locations, and character histories together.", tags: ["Creative", "Fantasy"], likes: 24, comments: 8, initials: "M", color: "rose" },
  { name: "Ren", handle: "@renwrites", time: "1 hr", type: "OPEN TALK", title: "What makes a good character?", body: "For me it’s the little contradictions. A character can be brave and still avoid one very specific conversation.", tags: ["Discussion", "Writing"], likes: 18, comments: 4, initials: "R", color: "blue" },
];
type ChatSummary = { id: string; name: string; last: string; time: string; streak: number; initials: string; color: string; unread: boolean; unreadCount: number; otherUserId: string; otherReadAt: string | null };
type ChatMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string; delivered_at?: string | null; edited_at?: string | null; deleted_at: string | null };
type DiscoveryProfile = { id: string; name: string; handle: string; age: string; bio: string; tags: string[]; hobbies: string[]; languages: string[]; availability: string; initials: string; color: string; mutuals: number; gender: Gender; categories: string[]; avatar: string | null; banner: string | null };
const iconAssets = {
  match: matchIcon,
  login: loginStreakIcon,
  chat: chatStreakIcon,
  xp: xpIcon,
  level: levelIcon,
  badge: achievementIcon,
};

function AssetIcon({ src, className = "" }: { src: string; className?: string }) {
  return <img src={src} className={className} alt="" />;
}
function Avatar({ name, initials, color = "lavender", size = "md" }: { name: string; initials: string; color?: string; size?: string }) {
  return <div className={`avatar ${color} ${size}`} aria-label={name}>{initials}</div>;
}
function App() {
  const [tab, setTab] = useState<Tab>("Home");
  const [selectedCategories, setSelectedCategories] = useState<Category[]>(["Friends"]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [selectedGenders, setSelectedGenders] = useState<Gender[]>([]);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [personIndex, setPersonIndex] = useState(0);
  const [streakOpen, setStreakOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState<string | null>(null);
  const [backendChats, setBackendChats] = useState<ChatSummary[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatMessagesRef = useRef<HTMLDivElement | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatDetailsOpen, setChatDetailsOpen] = useState(false);
  const [chatActionsOpen, setChatActionsOpen] = useState(false);
  const [selectedChatMessage, setSelectedChatMessage] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const chatHoldTimer = useRef<number | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [previewPerson, setPreviewPerson] = useState<DiscoveryProfile | null>(null);
  const [discoveryPeople, setDiscoveryPeople] = useState<DiscoveryProfile[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryError, setDiscoveryError] = useState("");
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const sheetPointerStart = useRef<number | null>(null);
  const bannerDragRef = useRef<{x:number;y:number;positionX:number;positionY:number} | null>(null);
  const [sheetDragOffset, setSheetDragOffset] = useState(0);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [fullProfile, setFullProfile] = useState<string | null>(null);
  const [profileActionsOpen, setProfileActionsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inappropriate content");
  const [reportDetails, setReportDetails] = useState("");
  const [blockedProfiles, setBlockedProfiles] = useState<string[]>([]);
  const [liked, setLiked] = useState<number[]>([]);
  const [saved, setSaved] = useState<number[]>([]);
  const [feedTab, setFeedTab] = useState<"For you" | "Following" | "Latest">("For you");
  const [feedQuery, setFeedQuery] = useState("");
  const [commentPost, setCommentPost] = useState<number | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentsByPost, setCommentsByPost] = useState<Record<number, string[]>>({});
  const [messageQuery, setMessageQuery] = useState("");
  const [activityFilter, setActivityFilter] = useState<"All" | "Connections" | "Messages" | "Community">("All");
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [profileName, setProfileName] = useState("Your space");
  const [profileBio, setProfileBio] = useState("A little corner for stories, ideas, and good company.");
  const [profileHandle, setProfileHandle] = useState("@yourusername");
  const [profileNickname, setProfileNickname] = useState("Your space");
  const [profileGender, setProfileGender] = useState<Gender>("Prefer not to say");
  const [profileTags, setProfileTags] = useState("Creative, Writing, Community");
  const [profileHobbies, setProfileHobbies] = useState("Reading, Music, Worldbuilding");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profileBanner, setProfileBanner] = useState("");
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profileBannerFile, setProfileBannerFile] = useState<File | null>(null);
  const [bannerPositionX, setBannerPositionX] = useState(50);
  const [bannerPositionY, setBannerPositionY] = useState(50);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [coinBalance, setCoinBalance] = useState(0);
  const [shopItems, setShopItems] = useState<Array<{id:string;slug:string;name:string;description:string;price:number;item_type:string}>>([]);
  const [shopBuying, setShopBuying] = useState<string | null>(null);
  const [nameCardCount, setNameCardCount] = useState(0);
  const [nameChangeDraft, setNameChangeDraft] = useState("");
  const [nameChangeBusy, setNameChangeBusy] = useState(false);
  const [profileGallery, setProfileGallery] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [hobbyDraft, setHobbyDraft] = useState("");
  const [profileLanguages, setProfileLanguages] = useState("Bahasa Indonesia, English");
  const [profileAvailability, setProfileAvailability] = useState("Active");
  const [activeProfileSelect, setActiveProfileSelect] = useState<"gender" | "availability" | null>(null);
  const [profileSelectClosing, setProfileSelectClosing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showActivityStatus, setShowActivityStatus] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => localStorage.getItem("ms-theme") === "light" ? "light" : "dark");
  useEffect(() => { localStorage.setItem("ms-theme", theme); }, [theme]);
  useEffect(() => {
    let active = true;
    const client = supabase;
    const loadProfile = async () => {
      if (!client) {
        if (active) setProfileLoading(false);
        return;
      }
      setProfileLoading(true);
      try {
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!user) return;
        const { data, error } = await client.from("profiles").select("id,username,telegram_username,display_name,bio,avatar_url,banner_url,banner_position_x,banner_position_y,gender,interests,hobbies,language_codes,availability").eq("id", user.id).maybeSingle();
        if (error) throw error;
        if (!active || !data) return;
        setProfileName(data.display_name || "Your space");
        setProfileNickname(data.display_name || "Your space");
        setProfileHandle(data.telegram_username ? "@"+data.telegram_username : "No Telegram username");
        setProfileBio(data.bio || "");
        setProfileGender((genders.includes(data.gender as Gender) ? data.gender : "Prefer not to say") as Gender);
        setProfileTags((data.interests || []).join(", "));
        setProfileHobbies((data.hobbies || []).join(", "));
        setBannerPositionX(Number(data.banner_position_x ?? 50));
        setBannerPositionY(Number(data.banner_position_y ?? 50));
        setProfileLanguages((data.language_codes || []).join(", "));
        setProfileAvailability(data.availability === "semi_active" ? "Semi-active" : data.availability === "hiatus" ? "On hiatus" : "Active");
        const media = [data.avatar_url, data.banner_url].filter(Boolean) as string[];
        const signed = await Promise.all(media.map(path => client.storage.from("profile-media").createSignedUrl(path, 60*60*24*6)));
        if (!active) return;
        if (data.avatar_url && signed[media.indexOf(data.avatar_url)]?.data?.signedUrl) setProfilePhoto(signed[media.indexOf(data.avatar_url)].data!.signedUrl);
        if (data.banner_url && signed[media.indexOf(data.banner_url)]?.data?.signedUrl) setProfileBanner(signed[media.indexOf(data.banner_url)].data!.signedUrl);
      } catch (error) {
        if (active) notify("Could not load your profile: " + (error instanceof Error ? error.message : String(error)));
      } finally {
        if (active) setProfileLoading(false);
      }
    };
    void loadProfile();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const client = supabase;
    const loadEconomy = async () => {
      if (!client) return;
      try {
        const { data: { user }, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!user) return;
        const [{ data: wallet, error: walletError }, { data: items, error: itemsError }, { data: inventory, error: inventoryError }] = await Promise.all([
          client.from("coin_wallets").select("balance").eq("user_id", user.id).maybeSingle(),
          client.from("shop_items").select("id,slug,name,description,price,item_type").eq("is_active", true).order("created_at", { ascending: true }),
          client.from("user_inventory").select("quantity,shop_items!inner(slug)").eq("user_id", user.id).eq("shop_items.slug", "name-change-card"),
        ]);
        if (walletError) throw walletError;
        if (itemsError) throw itemsError;
        if (inventoryError) throw inventoryError;
        if (!active) return;
        setCoinBalance(Number(wallet?.balance ?? 0));
        setShopItems((items ?? []).map(item => ({ ...item, price: Number(item.price) })));
        setNameCardCount((inventory ?? []).reduce((sum, row) => sum + Number(row.quantity ?? 0), 0));
      } catch (error) {
        if (active) notify("Could not load Coins: " + (error instanceof Error ? error.message : String(error)));
      }
    };
    void loadEconomy();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const loadDiscovery = async () => {
      if (!supabase) return;
      setDiscoveryLoading(true);
      setDiscoveryError("");
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) { setDiscoveryPeople([]); return; }
        const { data: profiles, error: profileError } = await supabase.from("profiles")
          .select("id,display_name,telegram_username,bio,avatar_url,banner_url,gender,interests,hobbies,language_codes,availability")
          .eq("is_discoverable", true).neq("id", user.id).order("updated_at", { ascending: false }).limit(100);
        if (profileError) throw profileError;
        const ids = (profiles ?? []).map(profile => profile.id);
        if (!ids.length) { if (active) setDiscoveryPeople([]); return; }
        const [{ data: categoryRows, error: categoryError }, { data: previousSwipes, error: swipeError }] = await Promise.all([
          supabase.from("user_seeking_categories").select("user_id,categories(name)").in("user_id", ids),
          supabase.from("swipes").select("target_id").eq("swiper_id", user.id).in("target_id", ids),
        ]);
        if (categoryError) throw categoryError;
        if (swipeError) throw swipeError;
        const categoryMap = new Map<string, string[]>();
        for (const row of categoryRows ?? []) {
          const relation = (row as any).categories;
          const name = Array.isArray(relation) ? relation[0]?.name : relation?.name;
          if (name) categoryMap.set(row.user_id, [...(categoryMap.get(row.user_id) ?? []), name]);
        }
        const swiped = new Set((previousSwipes ?? []).map(row => row.target_id));
        const candidates = (profiles ?? []).filter(profile => !swiped.has(profile.id));
        const paths = candidates.flatMap(profile => [profile.avatar_url, profile.banner_url]).filter(Boolean) as string[];
        const signedResults = paths.length
          ? await Promise.all(paths.map(async path => {
              const { data, error } = await supabase!.storage.from("profile-media").createSignedUrl(path, 86400);
              return { path, url: error ? null : data?.signedUrl ?? null, error: error?.message ?? null };
            }))
          : [];
        const signedMap = new Map(signedResults.map(result => [result.path, result.url]));
        const failedMedia = signedResults.filter(result => result.error);
        if (failedMedia.length) {
          console.warn("Discovery profile media signing failed", failedMedia.map(({ path, error }) => ({ path, error }))); notify("Profile photo access failed: " + failedMedia[0].error);
        }
        const mapped: DiscoveryProfile[] = candidates.map(profile => {
          const name = profile.display_name || profile.telegram_username || "Member";
          return { id: profile.id, name, handle: profile.telegram_username ? "@" + profile.telegram_username : "Mutual Space member",
            age: "", bio: profile.bio || "A new member of Mutual Space.", tags: [...(profile.interests ?? [])],
            initials: name.trim().slice(0, 1).toUpperCase() || "M", color: "lavender",
            mutuals: (profile.interests ?? []).length,
            gender: (genders.includes(profile.gender as Gender) ? profile.gender : "Prefer not to say") as Gender,
            categories: (categoryMap.get(profile.id)?.length ? categoryMap.get(profile.id)! : ["Friends"]), hobbies: [...(profile.hobbies ?? [])], languages: [...(profile.language_codes ?? [])], availability: profile.availability === "semi_active" ? "Semi-active" : profile.availability === "hiatus" ? "On hiatus" : "Active", avatar: profile.avatar_url ? signedMap.get(profile.avatar_url) ?? null : null, banner: profile.banner_url ? signedMap.get(profile.banner_url) ?? null : null };
        });
        if (active) setDiscoveryPeople(mapped);
      } catch (error) {
        if (active) { setDiscoveryError(error instanceof Error ? error.message : String(error)); setDiscoveryPeople([]); }
      } finally { if (active) setDiscoveryLoading(false); }
    };
    void loadDiscovery();
    return () => { active = false; };
  }, [tab, selectedCategories, selectedGenders]);

  useEffect(() => {
    let active = true;
    const loadChats = async () => {
      if (!supabase) return;
      try {
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!user) return;
        if (active) setCurrentUserId(user.id);
        const { data: memberships, error: membershipError } = await supabase.from("conversation_members").select("conversation_id,last_read_at").eq("user_id", user.id);
        if (membershipError) throw membershipError;
        const ids = [...new Set((memberships ?? []).map(row => row.conversation_id))];
        if (tab === "Messages" && ids.length) { await Promise.all(ids.map(conversationId => supabase!.rpc("mark_conversation_messages_delivered", { p_conversation_id: conversationId }))); }
        const readMap = new Map((memberships ?? []).map(row => [row.conversation_id, row.last_read_at]));
        if (!ids.length) { if (active) setBackendChats([]); return; }
        const [{ data: conversations, error: conversationsError }, { data: members, error: membersError }, { data: streaks, error: streakError }, { data: latestMessages, error: messagesError }] = await Promise.all([
          supabase.from("conversations").select("id,title,conversation_type,updated_at").in("id", ids).order("updated_at", { ascending: false }),
          supabase.from("conversation_members").select("conversation_id,user_id,last_read_at").in("conversation_id", ids).neq("user_id", user.id),
          supabase.from("chat_streaks").select("conversation_id,current_days").in("conversation_id", ids),
          supabase.from("messages").select("id,conversation_id,sender_id,body,created_at,delivered_at,deleted_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500),
        ]);
        if (conversationsError) throw conversationsError;
        if (membersError) throw membersError;
        if (streakError) throw streakError;
        if (messagesError) throw messagesError;
        const otherIds = [...new Set((members ?? []).map(row => row.user_id))];
        const { data: profiles, error: profilesError } = otherIds.length
          ? await supabase.from("profiles").select("id,display_name,telegram_username").in("id", otherIds)
          : { data: [], error: null };
        if (profilesError) throw profilesError;
        const profileMap = new Map((profiles ?? []).map(profile => [profile.id, profile]));
        const memberMap = new Map((members ?? []).map(member => [member.conversation_id, member.user_id]));
        const otherReadMap = new Map((members ?? []).map(member => [member.conversation_id, member.last_read_at]));
        const streakMap = new Map((streaks ?? []).map(streak => [streak.conversation_id, Number(streak.current_days ?? 0)]));
        const messageMap = new Map<string, any>();
        for (const item of latestMessages ?? []) if (!messageMap.has(item.conversation_id)) messageMap.set(item.conversation_id, item);
        const next = (conversations ?? []).map(conversation => {
          const otherId = memberMap.get(conversation.id);
          const profile = otherId ? profileMap.get(otherId) : null;
          const name = profile?.display_name || profile?.telegram_username || conversation.title || "Conversation";
          const latest = messageMap.get(conversation.id);
          const last = latest ? (latest.deleted_at ? "Message deleted" : latest.body || "Media message") : "Start a conversation";
          const date = latest?.created_at || conversation.updated_at;
          const elapsed = date ? Math.max(0, Date.now() - new Date(date).getTime()) : 0;
          const time = !date ? "" : elapsed < 60000 ? "now" : elapsed < 3600000 ? Math.floor(elapsed/60000)+"m" : elapsed < 86400000 ? Math.floor(elapsed/3600000)+"h" : Math.floor(elapsed/86400000)+"d";
          const unreadCount = (latestMessages ?? []).filter(item => item.conversation_id === conversation.id && item.sender_id !== user.id && !item.deleted_at && (!readMap.get(conversation.id) || new Date(item.created_at).getTime() > new Date(readMap.get(conversation.id) as string).getTime())).length;
          return { id: conversation.id, name, last, time, streak: streakMap.get(conversation.id) ?? 0, initials: name.trim().charAt(0).toUpperCase() || "M", color: "blue", unread: unreadCount > 0, unreadCount, otherUserId: otherId ?? "", otherReadAt: otherReadMap.get(conversation.id) ?? null };
        });
        if (active) setBackendChats(next);
      } catch (error) {
        if (active) notify("Could not load conversations: " + (error instanceof Error ? error.message : String(error)));
      }
    };
    void loadChats();
    return () => { active = false; };
  }, [tab]);

  useEffect(() => {
    if (chatMessagesRef.current) chatMessagesRef.current.scrollTop = chatMessagesRef.current.scrollHeight;
  }, [chatMessages]);

  useEffect(() => {
    if (tab !== "Messages" || !supabase || !currentUserId) return;
    const channel = supabase.channel("messages-inbox-" + currentUserId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, payload => {
        const incoming = payload.new as ChatMessage;
        if (incoming.sender_id !== currentUserId) void supabase!.rpc("mark_conversation_messages_delivered", { p_conversation_id: incoming.conversation_id });
        setBackendChats(current => current.map(chat => chat.id === incoming.conversation_id
          ? { ...chat, last: incoming.deleted_at ? "Message deleted" : incoming.body || "Media message", time: "now", unread: incoming.sender_id !== currentUserId && chatOpen !== incoming.conversation_id ? true : chat.unread, unreadCount: incoming.sender_id !== currentUserId && chatOpen !== incoming.conversation_id ? chat.unreadCount + 1 : chat.unreadCount }
          : chat));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members" }, payload => {
        const member = payload.new as { conversation_id: string; user_id: string; last_read_at: string | null };
        if (member.user_id !== currentUserId) setBackendChats(current => current.map(chat => chat.id === member.conversation_id ? { ...chat, otherReadAt: member.last_read_at } : chat));
      }).subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }, [tab, currentUserId, chatOpen]);

  useEffect(() => {
    if (!chatOpen || !supabase) { setChatMessages([]); return; }
    let active = true;
    setChatLoading(true);
    const loadMessages = async () => {
      try {
        const { data, error } = await supabase!.from("messages").select("id,conversation_id,sender_id,body,created_at,delivered_at,edited_at,deleted_at").eq("conversation_id", chatOpen).order("created_at", { ascending: true }).limit(500);
        if (error) throw error;
        if (active) {
          setChatMessages((data ?? []) as ChatMessage[]);
          const { error: readError } = await supabase!.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", chatOpen).eq("user_id", currentUserId);
          if (readError) throw readError;
          setBackendChats(current => current.map(chat => chat.id === chatOpen ? { ...chat, unread: false, unreadCount: 0 } : chat));
        }
      } catch (error) {
        if (active) notify("Could not load messages: " + (error instanceof Error ? error.message : String(error)));
      } finally {
        if (active) setChatLoading(false);
      }
    };
    void loadMessages();
    const channel = supabase.channel("messages-" + chatOpen)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: "conversation_id=eq." + chatOpen }, payload => {
        if (!active) return;
        if (payload.eventType === "INSERT") {
          const incoming = payload.new as ChatMessage;
          setChatMessages(current => current.some(item => item.id === incoming.id) ? current : [...current, incoming]);
          if (incoming.sender_id !== currentUserId) {
            void supabase!.rpc("mark_conversation_messages_delivered", { p_conversation_id: chatOpen });
            void supabase!.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", chatOpen).eq("user_id", currentUserId);
          }
        }
        if (payload.eventType === "UPDATE") setChatMessages(current => current.map(item => item.id === (payload.new as any).id ? payload.new as ChatMessage : item));
      }).subscribe();
    return () => { active = false; void supabase!.removeChannel(channel); };
  }, [chatOpen, currentUserId]);

  const sendChatMessage = async () => {
    const body = message.trim();
    if (!body || !chatOpen || !currentUserId || !supabase || chatSending) return;
    setChatSending(true);
    try {
      const { data, error } = await supabase.from("messages").insert({ conversation_id: chatOpen, sender_id: currentUserId, body, message_type: "text" }).select("id,conversation_id,sender_id,body,created_at,deleted_at").single();
      if (error) throw error;
      setChatMessages(current => current.some(item => item.id === data.id) ? current : [...current, data as ChatMessage]);
      setMessage("");
      setBackendChats(current => current.map(chat => chat.id === chatOpen ? { ...chat, last: body, time: "now" } : chat));
    } catch (error) {
      notify("Message failed: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setChatSending(false);
    }
  };

  const editChatMessage = async (item: ChatMessage) => {
    const nextBody = message.trim();
    if (!nextBody) { notify("Message cannot be empty."); return; }
    if (!supabase) { notify("Chat database is not connected. Refresh and try again."); return; }
    if (!currentUserId || item.sender_id !== currentUserId) { notify("You can only edit your own messages."); return; }
    if (chatSending) { notify("Please wait for the current message action to finish."); return; }
    setChatSending(true);
    try {
      const { data, error } = await supabase.from("messages")
        .update({ body: nextBody, edited_at: new Date().toISOString() })
        .eq("id", item.id).eq("sender_id", currentUserId).is("deleted_at", null)
        .select("id,conversation_id,sender_id,body,created_at,edited_at,deleted_at").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No message was updated. Check that this message still exists and belongs to your account.");
      setChatMessages(current => current.map(row => row.id === item.id ? data as ChatMessage : row));
      setBackendChats(current => current.map(chat => chat.id === item.conversation_id ? { ...chat, last: nextBody } : chat));
      setMessage(""); setEditingMessageId(null); setSelectedChatMessage(null);
      notify("Message edited");
    } catch (error) {
      notify("Could not edit message: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setChatSending(false);
    }
  };
  const deleteChatMessage = async (item: ChatMessage) => {
    if (!supabase) { notify("Chat database is not connected. Refresh and try again."); return; }
    if (!currentUserId || item.sender_id !== currentUserId) { notify("You can only delete your own messages."); return; }
    if (item.deleted_at) { setSelectedChatMessage(null); notify("This message was already deleted."); return; }
    if (chatSending) { notify("Please wait for the current message action to finish."); return; }
    setChatSending(true);
    try {
      const { data, error } = await supabase.from("messages")
        .update({ body: "This message was deleted", deleted_at: new Date().toISOString() })
        .eq("id", item.id).eq("sender_id", currentUserId).is("deleted_at", null)
        .select("id,conversation_id,sender_id,body,created_at,edited_at,deleted_at").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("No message was deleted. It may already be deleted or the database policy blocked the update.");
      setChatMessages(current => current.map(row => row.id === item.id ? data as ChatMessage : row));
      setBackendChats(current => current.map(chat => chat.id === item.conversation_id ? { ...chat, last: "This message was deleted" } : chat));
      setSelectedChatMessage(null);
      notify("Message deleted");
    } catch (error) {
      notify("Could not delete message: " + (error instanceof Error ? error.message : String(error)));
    } finally {
      setChatSending(false);
    }
  };
  const removeChatRoom = async () => {
    if (!supabase || !currentUserId || !chatOpen) return;
    const { error } = await supabase.from("conversation_members").delete().eq("conversation_id", chatOpen).eq("user_id", currentUserId);
    if (error) { notify("Could not delete chat room: " + error.message); return; }
    setBackendChats(current => current.filter(chat => chat.id !== chatOpen));
    setChatOpen(null); setChatActionsOpen(false); setChatDetailsOpen(false);
    notify("Chat room removed from your inbox");
  };
  const blockChatUser = async () => {
    if (!supabase || !currentUserId || !activeChat?.otherUserId) return;
    const { error } = await supabase.from("blocks").upsert({ blocker_id: currentUserId, blocked_id: activeChat.otherUserId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
    if (error) { notify("Could not block this user: " + error.message); return; }
    await removeChatRoom();
    notify("User blocked");
  };
  const reportChatUser = async () => {
    if (!supabase || !currentUserId || !activeChat?.otherUserId) return;
    const reason = window.prompt("Reason: harassment, spam, impersonation, inappropriate_content, safety_concern, or other", "harassment");
    if (!reason) return;
    const allowed = ["harassment","spam","impersonation","inappropriate_content","safety_concern","other"];
    if (!allowed.includes(reason)) { notify("Choose one of the listed report reasons"); return; }
    const details = window.prompt("Additional details (optional)", "") || "";
    const { error } = await supabase.from("reports").insert({ reporter_id: currentUserId, reported_user_id: activeChat.otherUserId, reason, details: details.slice(0,1500) });
    if (error) { notify("Could not submit report: " + error.message); return; }
    setChatActionsOpen(false); notify("Report submitted for review");
  };
  const purchaseShopItem = async (slug: string) => {
    const client = supabase;
    if (!client || shopBuying) return;
    setShopBuying(slug);
    try {
      const { data, error } = await client.rpc("purchase_shop_item", { p_item_slug: slug, p_quantity: 1 });
      if (error) throw error;
      if (!data?.ok) throw new Error("Purchase could not be completed.");
      setCoinBalance(Number(data.balance ?? 0));
      if (slug === "name-change-card") setNameCardCount(value => value + 1);
      notify("Item added to your inventory.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Purchase failed.");
    } finally {
      setShopBuying(null);
    }
  };

  const applyNameChange = async () => {
    const nextName = nameChangeDraft.trim();
    if (!supabase || nameChangeBusy) return;
    if (nextName.length < 2 || nextName.length > 40) { notify("Nickname must be 2–40 characters."); return; }
    setNameChangeBusy(true);
    try {
      const { data, error } = await supabase.rpc("use_name_change_card", { p_new_display_name: nextName });
      if (error) throw error;
      if (!data?.ok) throw new Error("Name change could not be completed.");
      setProfileName(nextName);
      setProfileNickname(nextName);
      setNameCardCount(value => Math.max(0, value - 1));
      setNameChangeDraft("");
      notify("Nickname changed successfully.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to change nickname.");
    } finally {
      setNameChangeBusy(false);
    }
  };

  const [allActivityRead, setAllActivityRead] = useState(false);
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [postComposer, setPostComposer] = useState(false);
  const [postText, setPostText] = useState("");
  const [toast, setToast] = useState("");
  const visiblePeople = discoveryPeople.filter(p => (selectedCategories.length === 0 || selectedCategories.some(c => p.categories.includes(c))) && (selectedGenders.length === 0 || selectedGenders.includes(p.gender)));
  const person = visiblePeople.length ? visiblePeople[personIndex % visiblePeople.length] : null;
  const connectToProfile = async (targetId: string) => {
    if (!supabase) { notify("Please open Mutual Space through Telegram."); return; }
    try {
      const { data, error } = await supabase.rpc("open_direct_conversation", { p_other_user_id: targetId });
      if (error) throw error;
      if (!data) throw new Error("Could not open this conversation.");
      setTab("Messages");
      setChatOpen(data as string);
      setPreviewPerson(null);
      setFullProfile(null);
      notify("Conversation ready.");
    } catch (error) { notify(error instanceof Error ? error.message : "Could not connect."); }
  };
  const activeChat = backendChats.find((c) => c.id === chatOpen);
  const nav = [
    { name: "Home" as Tab, icon: Users }, { name: "Discover" as Tab, icon: Compass },
    { name: "Messages" as Tab, icon: MessageCircle }, { name: "Activity" as Tab, icon: Bell },
    { name: "Profile" as Tab, icon: null },
  ];
  const notify = (text: string) => { setToast(text); window.setTimeout(() => setToast(""), 2100); };
  const closeProfileSelect = () => {
    if (!activeProfileSelect) return;
    setProfileSelectClosing(true);
    window.setTimeout(() => { setActiveProfileSelect(null); setProfileSelectClosing(false); }, 160);
  };
  const nextPerson = () => setPersonIndex((v) => v + 1);
  const commitChipDraft = (kind: "tag" | "hobby") => {
    const draft = kind === "tag" ? tagDraft : hobbyDraft;
    const current = kind === "tag" ? profileTags : profileHobbies;
    const value = draft.trim().replace(/,$/, "");
    if (value && !current.split(",").map(x => x.trim().toLowerCase()).includes(value.toLowerCase())) {
      const next = [...current.split(",").map(x => x.trim()).filter(Boolean), value].join(", ");
      if (kind === "tag") setProfileTags(next); else setProfileHobbies(next);
    }
    if (kind === "tag") setTagDraft(""); else setHobbyDraft("");
  };
  const toggleLike = (i: number) => setLiked((v) => v.includes(i) ? v.filter(x => x !== i) : [...v, i]);
  const toggleSave = (i: number) => setSaved((v) => v.includes(i) ? v.filter(x => x !== i) : [...v, i]);

  const content = useMemo(() => {
    if (tab === "Profile" && profileEditOpen) return (
      <form className="profile-editor-page" onSubmit={async e=>{e.preventDefault();if(!supabase){notify("Open Mutual Space inside Telegram to save your profile.");return;}setProfileSaving(true);try{const {data:{user},error:userError}=await supabase.auth.getUser();if(userError||!user)throw userError||new Error("Please sign in with Telegram first.");let avatarPath: string | undefined;let bannerPath: string | undefined;const upload=async(file:File,kind:"avatar"|"banner")=>{const client=supabase;if(!client)throw new Error("Supabase is not configured. Check the Vercel environment variables.");const extensions:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"};const ext=extensions[file.type];if(!ext)throw new Error("Unsupported image format. Please use JPG, PNG, WebP or GIF.");const limit=kind==="avatar"?5*1024*1024:8*1024*1024;if(file.size>limit)throw new Error("Image file is too large.");const path=user.id+"/"+kind+"-"+crypto.randomUUID()+"."+ext;try{const {error}=await client.storage.from("profile-media").upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});if(error)throw error;return path;}catch(cause){if(cause instanceof TypeError&&/fetch/i.test(cause.message))throw new Error("Storage connection failed before Supabase returned a response. Check the profile-media bucket, Vercel Supabase URL/key, and network/CORS settings.");throw cause;}};if(profilePhotoFile)avatarPath=await upload(profilePhotoFile,"avatar");if(profileBannerFile)bannerPath=await upload(profileBannerFile,"banner");const payload:any={id:user.id,display_name:profileNickname.trim()||"Your space",bio:profileBio.trim(),gender:profileGender,interests:[...profileTags.split(",").map(x=>x.trim()).filter(Boolean),tagDraft.trim()].filter((value,index,array)=>value&&array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index),hobbies:[...profileHobbies.split(",").map(x=>x.trim()).filter(Boolean),hobbyDraft.trim()].filter((value,index,array)=>value&&array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index),language_codes:profileLanguages.split(",").map(x=>x.trim()).filter(Boolean),availability:profileAvailability==="Semi-active"?"semi_active":profileAvailability==="On hiatus"?"hiatus":"active",banner_position_x:bannerPositionX,banner_position_y:bannerPositionY};if(avatarPath)payload.avatar_url=avatarPath;if(bannerPath)payload.banner_url=bannerPath;const {data:savedProfile,error}=await supabase.from("profiles").update(payload).eq("id",user.id).select("id").maybeSingle();if(error)throw error;if(!savedProfile)throw new Error("Your profile record was not found on the server. Please sign in again.");setProfileName(payload.display_name);setProfileTags(payload.interests.join(", "));setProfileHobbies(payload.hobbies.join(", "));setTagDraft("");setHobbyDraft("");if(avatarPath){const signed=await supabase.storage.from("profile-media").createSignedUrl(avatarPath,60*60*24*6);if(signed.data?.signedUrl)setProfilePhoto(signed.data.signedUrl);}if(bannerPath){const signed=await supabase.storage.from("profile-media").createSignedUrl(bannerPath,60*60*24*6);if(signed.data?.signedUrl)setProfileBanner(signed.data.signedUrl);}setProfilePhotoFile(null);setProfileBannerFile(null);setProfileEditOpen(false);notify("Profile saved to your account.");}catch(error){notify(error instanceof Error?error.message:"Unable to save profile.");}finally{setProfileSaving(false);}}}>
        <div className="profile-editor-top"><button type="button" className="editor-back" onClick={()=>setProfileEditOpen(false)}><ArrowLeft size={19}/><span>Back</span></button><div><span className="eyebrow">YOUR IDENTITY</span><h1>Edit profile</h1></div><button className="editor-save" type="submit" disabled={profileSaving || profileLoading}>{profileSaving ? "Saving…" : "Save"}</button></div>
        <div className="editor-photo-card"><div className="editor-photo-preview">{profilePhoto ? <img src={profilePhoto} alt="Profile preview"/> : <Avatar name={profileNickname} initials={(profileNickname.trim()[0] || "Y").toUpperCase()} size="xl"/>}</div><div><strong>Profile photo</strong><span>Choose a photo that represents you.</span></div><label className="photo-change-button">Add photos<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={e=>{const files=Array.from(e.target.files||[]);const valid=files.filter(f=>["image/jpeg","image/png","image/webp","image/gif"].includes(f.type)&&f.size<=5*1024*1024).slice(0,6-profileGallery.length);if(files.length!==valid.length)notify("Gallery supports up to 6 photos, 5 MB each");const urls=valid.map(f=>URL.createObjectURL(f));setProfileGallery(p=>[...p,...urls]);if(urls[0]){setProfilePhoto(urls[0]);setProfilePhotoFile(valid[0]||null);}e.target.value="";}}/></label></div>
        <section className="editor-banner-section">
          <div className="editor-banner-heading">
            <div><strong>Profile banner</strong><small>Add a cover image to personalize your profile.</small></div>
            <label className="photo-change-button">
              {profileBanner ? "Change banner" : "Add banner"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
                  notify("Use a JPG, PNG, WebP or GIF image.");
                  e.target.value = "";
                  return;
                }
                if (file.size > 8 * 1024 * 1024) {
                  notify("Banner image must be 8 MB or less");
                  e.target.value = "";
                  return;
                }
                setProfileBanner(URL.createObjectURL(file));
                setProfileBannerFile(file);
                e.target.value = "";
              }} />
            </label>
          </div>
          <div
            className={`editor-banner-preview ${profileBanner ? "has-image" : ""}`}
            style={profileBanner ? {
              backgroundImage: `linear-gradient(180deg,transparent 45%,rgba(10,8,14,.38)),url("${profileBanner}")`,
              backgroundPosition: `${bannerPositionX}% ${bannerPositionY}%`,
            } : undefined}
            onPointerDown={e => {
              if (!profileBanner) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              bannerDragRef.current = { x: e.clientX, y: e.clientY, positionX: bannerPositionX, positionY: bannerPositionY };
            }}
            onPointerMove={e => {
              const start = bannerDragRef.current;
              if (!start || !profileBanner) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setBannerPositionX(Math.max(0, Math.min(100, start.positionX - ((e.clientX - start.x) / Math.max(rect.width, 1)) * 100)));
              setBannerPositionY(Math.max(0, Math.min(100, start.positionY - ((e.clientY - start.y) / Math.max(rect.height, 1)) * 100)));
            }}
            onPointerUp={() => { bannerDragRef.current = null; }}
            onPointerCancel={() => { bannerDragRef.current = null; }}
            role="img"
            aria-label="Drag to position your profile banner"
          >
            {!profileBanner && <><ImagePlus size={22} /><span>Banner preview · choose any image ratio</span></>}
            {profileBanner && <span className="banner-drag-hint">Drag to reposition</span>}
          </div>
          {profileBanner && (
            <div className="banner-crop-controls">
              <small>Drag the image inside the preview to choose exactly which area appears on your profile.</small>
              <button type="button" className="editor-banner-remove" onClick={() => { setProfileBanner(""); setProfileBannerFile(null); setBannerPositionX(50); setBannerPositionY(50); }}>Remove banner</button>
            </div>
          )}
        </section>
        {profileGallery.length>0&&<div className="editor-gallery"><div className="editor-gallery-heading"><strong>Photo gallery</strong><small>Tap a photo to set it as your main picture.</small></div><div className="editor-gallery-grid">{profileGallery.map((src,i)=><div className={profilePhoto===src?"main":""} key={src}><button type="button" className="gallery-photo-select" onClick={()=>setProfilePhoto(src)}><img src={src} alt={"Gallery photo "+(i+1)}/>{profilePhoto===src&&<span>Main</span>}</button><button type="button" className="gallery-photo-remove" aria-label="Remove photo" onClick={()=>{setProfileGallery(p=>p.filter(x=>x!==src));if(profilePhoto===src)setProfilePhoto(profileGallery.find(x=>x!==src)||"");}}><X size={13}/></button></div>)}</div></div>}
        <section className="editor-section"><div className="editor-section-heading"><span>01</span><div><h2>Basic information</h2><p>How people will recognize you.</p></div></div>
          <label className="editor-field">Nickname<input value={profileNickname} readOnly aria-readonly="true" maxLength={32}/><small>Your nickname is synced from your saved Mutual Space profile. Changing it requires a Name Change Card.</small></label><div className="name-card-editor"><div><strong>Name Change Card</strong><small>{nameCardCount} available in your inventory</small></div><div className="name-card-change"><input value={nameChangeDraft} onChange={e=>setNameChangeDraft(e.target.value)} maxLength={40} placeholder="Enter new nickname"/><button type="button" disabled={nameCardCount<1 || nameChangeBusy || nameChangeDraft.trim().length<2} onClick={()=>void applyNameChange()}>{nameChangeBusy?"Applying…":"Use card"}</button></div></div>
          
          <div className={`editor-field ${activeProfileSelect === "gender" ? "is-select-open" : ""}`}><span>Gender</span><div className="editor-select-wrap"><button type="button" className={`editor-select-trigger ${activeProfileSelect === "gender" ? "is-open" : ""}`} aria-expanded={activeProfileSelect === "gender"} onClick={()=>{setProfileSelectClosing(false);setActiveProfileSelect(v=>v === "gender" ? null : "gender");}}><span>{profileGender}</span><ChevronDown size={17}/></button>{activeProfileSelect === "gender" && <><button type="button" className="editor-select-dismiss" aria-label="Close gender options" onClick={closeProfileSelect}/><div className={`editor-select-menu ${profileSelectClosing ? "closing" : ""}`}>{genders.map(g=><button type="button" key={g} className={`editor-select-option ${profileGender === g ? "selected" : ""}`} onClick={()=>{setProfileGender(g);closeProfileSelect();}}><span>{g}</span>{profileGender === g && <Check size={16}/>}</button>)}</div></>}</div><small>Choose what you’re comfortable displaying.</small></div>
          <label className="editor-field">Bio<textarea value={profileBio} onChange={e=>setProfileBio(e.target.value)} maxLength={180} placeholder="Tell the community a little about yourself."/></label>
        </section>
        <section className="editor-section"><div className="editor-section-heading"><span>02</span><div><h2>Interests & hobbies</h2><p>Help people find things in common with you.</p></div></div>
          <div className="editor-field"><span>Tags</span><div className="editor-chip-editor">{profileTags.split(",").map(t=>t.trim()).filter(Boolean).map(t=><button type="button" className="editor-chip" key={t} onClick={()=>setProfileTags(v=>v.split(",").map(x=>x.trim()).filter(x=>x && x!==t).join(", "))}>{t}<X size={12}/></button>)}<input value={tagDraft} onChange={e=>setTagDraft(e.target.value)} onBlur={()=>commitChipDraft("tag")} onKeyDown={e=>{if(e.key==="Enter"||e.key===","){e.preventDefault();commitChipDraft("tag");}}} placeholder="Type a tag and press Enter"/><button type="button" className="editor-chip-add" onClick={()=>commitChipDraft("tag")}>Add</button></div><small>Tap a tag to remove it.</small></div>
          <div className="editor-field"><span>Hobbies</span><div className="editor-chip-editor">{profileHobbies.split(",").map(t=>t.trim()).filter(Boolean).map(t=><button type="button" className="editor-chip hobby" key={t} onClick={()=>setProfileHobbies(v=>v.split(",").map(x=>x.trim()).filter(x=>x && x!==t).join(", "))}>{t}<X size={12}/></button>)}<input value={hobbyDraft} onChange={e=>setHobbyDraft(e.target.value)} onBlur={()=>commitChipDraft("hobby")} onKeyDown={e=>{if(e.key==="Enter"||e.key===","){e.preventDefault();commitChipDraft("hobby");}}} placeholder="Add a hobby and press Enter"/><button type="button" className="editor-chip-add" onClick={()=>commitChipDraft("hobby")}>Add</button></div></div>
        </section>
        <section className="editor-section"><div className="editor-section-heading"><span>04</span><div><h2>Availability</h2><p>Let others know when you’re usually around.</p></div></div>
          <label className="editor-field">Languages<input value={profileLanguages} onChange={e=>setProfileLanguages(e.target.value)} placeholder="Bahasa Indonesia, English"/></label>
          <div className="editor-field"><span>Availability</span><div className="editor-select-wrap"><button type="button" className={`editor-select-trigger ${activeProfileSelect === "availability" ? "is-open" : ""}`} aria-expanded={activeProfileSelect === "availability"} onClick={()=>{setProfileSelectClosing(false);setActiveProfileSelect(v=>v === "availability" ? null : "availability");}}><span>{profileAvailability}</span><ChevronDown size={17}/></button>{activeProfileSelect === "availability" && <><button type="button" className="editor-select-dismiss" aria-label="Close availability options" onClick={closeProfileSelect}/><div className={`editor-select-menu ${profileSelectClosing ? "closing" : ""}`}>{["Active","Semi-active","On hiatus"].map(status=><button type="button" key={status} className={`editor-select-option ${profileAvailability === status ? "selected" : ""}`} onClick={()=>{setProfileAvailability(status);closeProfileSelect();}}><span>{status}</span>{profileAvailability === status && <Check size={16}/>}</button>)}</div></>}</div></div>
        </section>
        <p className="editor-note">{profileLoading ? "Loading your account profile…" : "Your changes are saved securely to your Mutual Space account."}</p>
        <button className="editor-save-bottom" type="submit" disabled={profileSaving || profileLoading}>{profileSaving ? "Saving…" : "Save changes"}</button>
      </form>
    );
    if (tab === "Home") return (
      <section className="home-discovery">
        <div className="home-brand-row">
          <img src={brandLogo} alt="Mutual Space" />
          <div className="home-brand-copy"><strong>Mutual Space</strong><span>Your space to find your people.</span></div>
          <button className={`home-filter-button home-filter-inline ${categoryOpen ? "open" : ""}`} onClick={() => setCategoryOpen(v => !v)} aria-label="Open discovery filters">
            <SlidersHorizontal size={17}/><span>Filters</span><small>{selectedCategories.length + selectedGenders.length || "All"}</small>
          </button>
        </div>
        {categoryOpen && <>
          <button className="category-dismiss" aria-label="Close filters" onClick={() => setCategoryOpen(false)}/>
          <div className="combined-filter-popover">
            <div className="category-popover-head"><div><b>Discovery filters</b><small>Choose categories and gender</small></div><button onClick={() => {setSelectedCategories([]);setSelectedGenders([]);}}>Clear all</button></div>
            <div className="filter-section-label">CATEGORIES</div>
            <div className="category-options">{categories.map(c => <button key={c} className={`category-option ${selectedCategories.includes(c) ? "selected" : ""}`} onClick={() => setSelectedCategories(v => v.includes(c) ? v.filter(x => x !== c) : [...v, c])}><span>{c}</span><i>{selectedCategories.includes(c) && <Check size={13}/>}</i></button>)}</div>
            <div className="filter-section-label">GENDER</div>
            <div className="category-options">{genders.map(g => <button key={g} className={`category-option ${selectedGenders.includes(g) ? "selected" : ""}`} onClick={() => setSelectedGenders(v => v.includes(g) ? v.filter(x => x !== g) : [...v, g])}><span>{g}</span><i>{selectedGenders.includes(g) && <Check size={13}/>}</i></button>)}</div>
            <div className="category-popover-foot"><span>{selectedCategories.length} categories · {selectedGenders.length ? selectedGenders.length + " genders" : "All genders"}</span><button onClick={() => {setCategoryOpen(false);setPersonIndex(0);}}>Apply</button></div>
          </div>
        </>}
        {visiblePeople.length === 0 ? <div className="home-empty-state"><Sparkles size={25}/><strong>{discoveryLoading ? "Finding your people…" : discoveryError ? "Could not load profiles" : "No profiles available yet"}</strong><span>{discoveryError || "Profiles appear here when members enable discovery and match your filters."}</span></div> : person && <article key={person.id + "-" + personIndex} className="profile-card profile-card-enter home-photo-card" onPointerDown={e => setDragStart(e.clientX)} onPointerUp={e => { if (dragStart !== null) { const delta = e.clientX - dragStart; if (Math.abs(delta) > 65) { if (delta < 0) notify("Skipped profile"); else notify("Connection request sent"); nextPerson(); } setDragStart(null); setDragOffset(0); } }} onPointerCancel={() => { setDragStart(null); setDragOffset(0); }} style={{touchAction:"pan-y",transform: dragStart === null ? undefined : `translateX(${dragOffset}px) rotate(${dragOffset / 24}deg)`}} onPointerMove={e => { if (dragStart !== null) setDragOffset(e.clientX-dragStart); }}>
          <div className={`profile-art ${person.color} ${person.avatar ? "has-profile-photo" : ""}`}>{person.avatar ? <><img className="profile-art-backdrop" src={person.avatar} alt="" aria-hidden="true"/><img className="profile-art-photo" src={person.avatar} alt={`${person.name} profile photo`} onError={() => notify("Profile photo URL could not be loaded.")} /></> : <><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="profile-monogram">{person.initials}</div></>}<span className="profile-badge"><span className="online-dot"/> Mutual Space member</span><button className="more-button" type="button" aria-label="More profile actions" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();setProfileActionsOpen(v=>!v);}}><MoreHorizontal size={20}/></button>{profileActionsOpen && !fullProfile && <div className="profile-action-popover home-action-popover" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}><button className="profile-action-item report" onClick={()=>{setFullProfile(person.name);setProfileActionsOpen(false);setReportOpen(true);}}><span className="profile-action-icon"><Flag size={17}/></span><span><strong>Report profile</strong><small>Report a concern</small></span></button><button className="profile-action-item danger" onClick={()=>{setFullProfile(person.name);setProfileActionsOpen(false);setBlockConfirmOpen(true);}}><span className="profile-action-icon"><Ban size={17}/></span><span><strong>Block user</strong><small>Stop seeing this profile</small></span></button></div>}</div>
          <div className="home-photo-overlay"><div className="home-photo-identity"><div className="profile-name-row"><div><h2>{person.name}</h2><span>{person.handle}</span></div><span className="age-pill">{person.gender}</span></div><p className="profile-bio">{person.bio}</p><div className="tag-row">{person.categories.slice(0,3).map(t => <span className="tag" key={t}>{t}</span>)}</div><div className="profile-foot"><span><Users size={14}/> {person.mutuals} shared interests</span><span><Globe2 size={14}/> Community</span></div><button className="home-view-profile" onClick={e=>{e.stopPropagation();setPreviewPerson(person);setPreviewExpanded(false);}}>View full profile <ChevronRight size={14}/></button></div><div className="home-photo-actions"><button className="round-action pass" onClick={e=>{e.stopPropagation();notify("Skipped profile");nextPerson();}} aria-label="Skip"><X size={23}/></button><button className="connect-action" onClick={e=>{e.stopPropagation();void connectToProfile(person.id);}}><Heart size={18} fill="currentColor"/> Connect</button><button className="round-action spark" onClick={e=>{e.stopPropagation();notify("Intro highlight used");}} aria-label="Highlight"><Sparkles size={20}/></button></div></div>
        </article>}
      </section>
    );
    if (tab === "Discover") return (
      <>
        <div className="section-heading"><div><span className="eyebrow">THE COMMUNITY</span><h1>Discover <em>stories.</em></h1><p>Ideas, conversations, and creative calls.</p></div><button className="icon-button" onClick={() => setPostComposer(true)}><Plus size={21}/></button></div>
        <div className="feed-tabs">{(["For you","Following","Latest"] as const).map(t=><button key={t} className={feedTab===t?"selected":""} onClick={()=>setFeedTab(t)}>{t}</button>)}</div>
        <div className="feed-search"><Search size={16}/><input value={feedQuery} onChange={e=>setFeedQuery(e.target.value)} placeholder="Search posts, topics, or tags..."/>{feedQuery && <button onClick={()=>setFeedQuery("")} aria-label="Clear search"><X size={14}/></button>}</div>
        <button className="composer-teaser" onClick={() => setPostComposer(true)}><Avatar name="You" initials="Y" size="sm"/><span>Share something with your space...</span><ImagePlus size={18}/></button>
        {feed.filter(post => !feedQuery || [post.name,post.title,post.body,...post.tags].join(" ").toLowerCase().includes(feedQuery.toLowerCase())).map(post => {const i=feed.indexOf(post);return <article className="post-card" key={post.name}><div className="post-head"><button className="post-author-trigger" onClick={()=>setFullProfile(post.name)}><Avatar name={post.name} initials={post.initials} color={post.color}/><span className="post-author"><strong>{post.name}</strong><span>{post.handle} · {post.time}</span></span></button><button className="plain-icon" onClick={() => notify("Post options")}><MoreHorizontal size={20}/></button></div><span className="post-type">{post.type}</span><h3>{post.title}</h3><p>{post.body}</p><div className="tag-row">{post.tags.map(t => <span className="tag" key={t}>{t}</span>)}</div><div className="post-actions"><button className={liked.includes(i) ? "liked" : ""} onClick={() => toggleLike(i)}><Heart size={17} fill={liked.includes(i) ? "currentColor" : "none"}/>{post.likes + (liked.includes(i) ? 1 : 0)}</button><button onClick={() => setCommentPost(i)}><MessageCircle size={17}/>{post.comments + (commentsByPost[i]?.length || 0)}</button><button onClick={() => notify("Share link copied")}><Send size={16}/></button><button className={saved.includes(i) ? "saved" : ""} onClick={() => toggleSave(i)}><Bookmark size={17} fill={saved.includes(i) ? "currentColor" : "none"}/></button></div></article>})}
        {feed.filter(post => !feedQuery || [post.name,post.title,post.body,...post.tags].join(" ").toLowerCase().includes(feedQuery.toLowerCase())).length===0 && <div className="empty-state-card"><Search size={22}/><strong>No posts found</strong><span>Try another keyword or tag.</span></div>}
      </>
    );
    if (tab === "Messages") return (
      <>
        <div className="section-heading"><div><span className="eyebrow">YOUR CONNECTIONS</span><h1>Messages<span className="title-dot">.</span></h1><p>Conversations with your people.</p></div></div>
        <div className="message-search"><Search size={17}/><input value={messageQuery} onChange={e=>setMessageQuery(e.target.value)} placeholder="Search conversations"/></div>
        <div className="chat-list">{backendChats.filter(c=>[c.name,c.last].join(" ").toLowerCase().includes(messageQuery.toLowerCase())).map(c => <button className={`chat-row ${c.unread ? "unread" : ""}`} key={c.id} onClick={() => setChatOpen(c.id)}><Avatar name={c.name} initials={c.initials} color={c.color}/><div className="chat-main"><div><strong>{c.name}</strong><span>{c.time}</span></div><p>{c.last}</p><div className="chat-streak"><AssetIcon src={iconAssets.chat}/> <b>{c.streak || "Start a streak"}</b><span>{c.streak ? "day chat streak" : "Say hello to begin"}</span></div></div>{c.unreadCount > 0 && <span className="chat-unread-label">{c.unreadCount} new</span>}<ChevronRight size={17} className="chat-chevron"/></button>)}{backendChats.filter(c=>[c.name,c.last].join(" ").toLowerCase().includes(messageQuery.toLowerCase())).length===0 && <div className="empty-state-card"><MessageCircle size={22}/><strong>No conversations yet</strong><span>Your conversations will appear here.</span></div>}</div>
      </>
    );
    if (tab === "Activity") return (
      <>
        <div className="section-heading"><div><span className="eyebrow">YOUR SPACE, IN MOTION</span><h1>Activity<span className="title-dot">.</span></h1><p>Little updates from your community.</p></div><button className="icon-button" onClick={() => setAllActivityRead(true)} aria-label="Mark all as read"><Check size={19}/></button></div>
        <div className="activity-filter-tabs">{(["All","Connections","Messages","Community"] as const).map(t=><button key={t} className={activityFilter===t?"selected":""} onClick={()=>setActivityFilter(t)}>{t}</button>)}</div>
        <div className="activity-overview"><div className="activity-overview-icon"><Bell size={19}/></div><div><strong>You're in the loop</strong><span>Your latest community updates, all in one place.</span></div><div className="activity-count"><b>{allActivityRead ? 0 : 3}</b><small>NEW</small></div></div>
        <div className="activity-group activity-group-modern"><div className="activity-group-title"><span className="eyebrow">TODAY</span><span>RECENT UPDATES</span></div>
          {(activityFilter==="All" || activityFilter==="Connections") && <div className={`activity-row activity-card ${allActivityRead ? "" : "unread"}`}><div className="activity-icon match"><AssetIcon src={iconAssets.match}/></div><div className="activity-copy"><div className="activity-title-line"><strong>New mutual connection</strong><time>12m</time></div><p>You and Aster share interests in fantasy writing.</p><span className="activity-context"> <Users size={12}/> CONNECTIONS</span></div>{!allActivityRead && <i className="activity-unread-dot"/>}</div>}
          {(activityFilter==="All" || activityFilter==="Messages") && <div className={`activity-row activity-card ${allActivityRead ? "" : "unread"}`}><div className="activity-icon message"><MessageCircle size={18}/></div><div className="activity-copy"><div className="activity-title-line"><strong>New message</strong><time>38m</time></div><p>Nara sent you a moodboard.</p><span className="activity-context"><MessageCircle size={12}/> MESSAGES</span></div>{!allActivityRead && <i className="activity-unread-dot"/>}</div>}
          {(activityFilter==="All" || activityFilter==="Community") && <div className="activity-row activity-card"><div className="activity-icon xp"><AssetIcon src={iconAssets.xp}/></div><div className="activity-copy"><div className="activity-title-line"><strong>XP earned</strong><time>1h</time></div><p>You earned 25 XP for participating today.</p><span className="activity-context"><Sparkles size={12}/> MILESTONE</span></div></div>}
        </div>
        {activityFilter==="All" || activityFilter==="Community" ? <div className="activity-group activity-group-modern"><div className="activity-group-title"><span className="eyebrow">YESTERDAY</span><span>EARLIER</span></div>
          <div className="activity-row activity-card"><div className="activity-icon like"><Heart size={18}/></div><div className="activity-copy"><div className="activity-title-line"><strong>Your post got attention</strong><time>Yesterday</time></div><p>Someone appreciated your introduction.</p><span className="activity-context"><Heart size={12}/> COMMUNITY</span></div></div>
        </div> : null}
      </>
    );
    return (
      <>
        <div className={`profile-cover ${profileBanner ? "has-custom-banner" : ""}`} style={profileBanner ? {backgroundImage:`linear-gradient(180deg,rgba(12,9,16,.08),rgba(12,9,16,.42)),url("${profileBanner}")`,backgroundPosition:`${bannerPositionX}% ${bannerPositionY}%`} : undefined}>{!profileBanner && <><div className="cover-glow"/><img src={brandLogo} alt="Mutual Space" /></>}</div>
        <div className="my-profile">{profilePhoto ? <img className="my-profile-photo" src={profilePhoto} alt="Your profile"/> : <Avatar name={profileName} initials={(profileName.trim()[0] || "Y").toUpperCase()} size="xl"/>}<button className="edit-profile" onClick={() => setProfileEditOpen(true)}>Edit profile</button><h1>{profileName}<span className="title-dot">.</span></h1><p className="handle">{profileHandle}</p><p className="my-bio">{profileBio}</p><div className="my-profile-tags">{profileTags.split(",").map(t=>t.trim()).filter(Boolean).slice(0,8).map(t=><span key={t}>{t}</span>)}</div><div className="my-profile-detail-group"><strong>Hobbies</strong><div className="my-profile-tags hobby-tags">{profileHobbies.split(",").map(t=>t.trim()).filter(Boolean).slice(0,8).map(t=><span key={t}>{t}</span>)}</div></div><div className="my-profile-details"><span>{profileGender}</span><span>{profileLanguages.split(",").map(t=>t.trim()).filter(Boolean).join(" · ")}</span><span>{profileAvailability}</span></div><div className="profile-stats"><div><b>12</b><span>Connections</span></div><div><b>08</b><span>Posts</span></div><div><b>Lv. 04</b><span>Explorer</span></div></div></div>
        <div className="progress-card"><div className="progress-top"><span><AssetIcon src={iconAssets.level}/> Level 04 · Explorer</span><b>680 / 900 XP</b></div><div className="progress-track"><i/></div><div className="progress-bottom"><span>220 XP to next level</span><span><AssetIcon src={iconAssets.xp}/> +25 today</span></div></div>
        <div className="profile-menu"><button onClick={() => notify("Achievements coming soon")}><AssetIcon src={iconAssets.badge}/> Achievements <ChevronRight size={17}/></button><button onClick={() => setSettingsOpen(true)}><Settings size={18}/> Settings <ChevronRight size={17}/></button><button onClick={() => setSettingsOpen(true)}><ShieldCheck size={18}/> Privacy & safety <ChevronRight size={17}/></button></div>
      </>
    );
  }, [tab, selectedCategories, categoryOpen, selectedGenders, personIndex, person, visiblePeople.length, liked, saved, postComposer, dragStart, dragOffset, feedTab, feedQuery, messageQuery, activityFilter, profileName, profileBio, profileHandle, profileEditOpen, profileNickname, profileGender, profileTags, profileHobbies, profileLanguages, profileAvailability, profilePhoto, profileBanner, profileGallery, tagDraft, hobbyDraft, activeProfileSelect, profileSelectClosing, profileLoading, profileSaving, commentsByPost, allActivityRead, profileActionsOpen, reportOpen, blockConfirmOpen, reportReason, reportDetails, blockedProfiles]);

  const fullProfileData: DiscoveryProfile | null = fullProfile ? (discoveryPeople.find(p => p.name === fullProfile) ?? (() => { const fallback = people.find(p => p.name === fullProfile); return fallback ? { id: "", name: fallback.name, handle: fallback.handle, age: fallback.age, bio: fallback.bio, tags: fallback.tags, hobbies: [], languages: [], availability: "Not specified", initials: fallback.initials, color: fallback.color, mutuals: fallback.mutuals, gender: fallback.gender as Gender, categories: fallback.categories, avatar: null, banner: null } : { id: "", name: fullProfile, handle: "Mutual Space member", age: "", bio: "A member of Mutual Space.", tags: [], hobbies: [], languages: [], availability: "Not specified", initials: fullProfile.slice(0,1), color: "lavender", mutuals: 0, gender: "Prefer not to say" as Gender, categories: [], avatar: null, banner: null }; })()) : null;

  if (fullProfile && fullProfileData) return (
    <div className="app-shell full-profile-shell">
      <header className="full-profile-header"><button className="icon-button" onClick={()=>setFullProfile(null)}><ArrowLeft size={20}/></button><strong>Profile</strong><button className="plain-icon" aria-label="More profile actions" onClick={()=>setProfileActionsOpen(v=>!v)}><MoreHorizontal size={20}/></button></header>
      <main className="full-profile-content"><div className={`full-profile-art ${fullProfileData.color}`} style={fullProfileData.banner ? {backgroundImage:`linear-gradient(180deg,rgba(12,12,18,.08),rgba(12,12,18,.42)),url("${fullProfileData.banner}")`,backgroundSize:"cover",backgroundPosition:"center"} : undefined}><span className="profile-badge"><i className="online-dot"/> Mutual Space member</span></div><div className="full-profile-identity">{fullProfileData.avatar ? <img className="full-profile-avatar-photo" src={fullProfileData.avatar} alt={`${fullProfileData.name} profile photo`} onError={() => notify("Full profile avatar could not be loaded.")} /> : <Avatar name={fullProfileData.name} initials={fullProfileData.initials} color={fullProfileData.color} size="xl"/>}<div><h1>{fullProfileData.name}</h1><span>{fullProfileData.handle}</span></div><span className="age-pill">{fullProfileData.gender}</span></div><p className="full-profile-bio">{fullProfileData.bio}</p><div className="full-profile-stats"><div><b>{fullProfileData.mutuals}</b><span>Shared interests</span></div><div><b>{fullProfileData.categories.length}</b><span>Categories</span></div><div><b>{fullProfileData.age}</b><span>Age range</span></div></div><section className="full-profile-section"><h3>Categories</h3><div className="tag-row">{fullProfileData.categories.map(c=><span className="tag" key={c}>{c}</span>)}</div></section><section className="full-profile-section"><h3>Interests & tags</h3><div className="tag-row">{fullProfileData.tags.map(t=><span className="tag" key={t}>{t}</span>)}</div></section><section className="full-profile-section"><h3>Hobbies</h3><div className="tag-row">{fullProfileData.hobbies.length ? fullProfileData.hobbies.map(t=><span className="tag" key={t}>{t}</span>) : <span className="muted">Not added yet</span>}</div></section><section className="full-profile-section"><h3>Preferences</h3><div className="profile-detail-row"><Globe2 size={16}/><span>Language</span><b>{fullProfileData.languages.length ? fullProfileData.languages.join(" · ") : "Not specified"}</b></div><div className="profile-detail-row"><Clock3 size={16}/><span>Availability</span><b>{fullProfileData.availability}</b></div></section><div className="full-profile-action-row"><button className="connect-action" onClick={()=>{if("id" in fullProfileData && typeof fullProfileData.id === "string") void connectToProfile(fullProfileData.id);}}>Connect</button><button className="profile-more-action" onClick={()=>setProfileActionsOpen(v=>!v)}><MoreHorizontal size={18}/> More</button></div></main>
      {profileActionsOpen && <div className="profile-action-popover full-profile-action-popover" onClick={e=>e.stopPropagation()}><button className="profile-action-item report" onClick={()=>{setProfileActionsOpen(false);setReportOpen(true);}}><span className="profile-action-icon"><Flag size={17}/></span><span><strong>Report profile</strong><small>Tell us what’s wrong</small></span></button><button className="profile-action-item danger" onClick={()=>{setProfileActionsOpen(false);setBlockConfirmOpen(true);}}><span className="profile-action-icon"><Ban size={17}/></span><span><strong>Block user</strong><small>Stop contact and discovery</small></span></button></div>}
      {reportOpen && <div className="modal-backdrop" onClick={()=>setReportOpen(false)}><section className="report-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">SAFETY FIRST</span><h2>Report profile</h2><p>Select the reason that best describes the issue.</p></div><button className="plain-icon" onClick={()=>setReportOpen(false)}><X/></button></div><div className="report-reasons">{["Inappropriate content","Harassment or bullying","Hate or discrimination","Spam or scam","Impersonation or fake profile","Underage safety concern","Other"].map(reason=><label className={reportReason===reason?"report-reason selected":"report-reason"} key={reason}><span>{reason}</span><input type="radio" name="report-reason" value={reason} checked={reportReason===reason} onChange={()=>setReportReason(reason)}/></label>)}</div><label className="report-details-label">Additional details <span>Optional</span><textarea value={reportDetails} onChange={e=>setReportDetails(e.target.value)} maxLength={500} placeholder="Share any context that may help our moderation team..."/></label><p className="modal-footnote">Please report only genuine concerns. If someone is in immediate danger, contact a trusted adult or local emergency services.</p><button className="connect-action full" onClick={()=>{setReportOpen(false);setReportDetails("");notify("Report submitted for review (UI preview)");}}>Submit report</button></section></div>}
      {blockConfirmOpen && <div className="modal-backdrop" onClick={()=>setBlockConfirmOpen(false)}><section className="block-confirm-modal" onClick={e=>e.stopPropagation()}><div className="block-confirm-icon"><Ban size={24}/></div><span className="eyebrow">YOUR SPACE, YOUR CHOICE</span><h2>Block {fullProfileData.name}?</h2><p>You won’t see each other in discovery or be able to message one another. You can unblock them later in settings.</p><div className="block-confirm-actions"><button className="profile-more-action" onClick={()=>setBlockConfirmOpen(false)}>Cancel</button><button className="block-confirm-button" onClick={()=>{const who=fullProfileData.name;setBlockedProfiles(v=>v.includes(who)?v:[...v,who]);setBlockConfirmOpen(false);setFullProfile(null);notify("Profile blocked (UI preview)");}}>Block profile</button></div></section></div>}
    </div>
  );

  if (chatOpen && activeChat) return (
    <div className={`app-shell chat-shell ${theme === "light" ? "light-theme" : ""}`}>
      <header className="chat-header">
        <button className="icon-button" onClick={() => { setChatOpen(null); setChatDetailsOpen(false); setChatActionsOpen(false); }}><ArrowLeft size={20}/></button>
        <Avatar name={activeChat.name} initials={activeChat.initials} color={activeChat.color}/>
        <div><strong>{activeChat.name}</strong><span><i className="online-dot"/> Conversation</span></div>
        <button className="plain-icon" aria-label="Conversation options" onClick={() => setChatActionsOpen(v => !v)}><MoreHorizontal/></button>
      </header>
      {chatActionsOpen && <div className="chat-room-actions">
        <button onClick={() => { setChatActionsOpen(false); setChatDetailsOpen(true); }}><MessageCircle size={17}/> Conversation details</button>
        <button onClick={() => { void reportChatUser(); }}><Flag size={17}/> Report user</button>
        <button className="danger" onClick={() => { if (window.confirm("Block this user and remove this chat?")) void blockChatUser(); }}><Ban size={17}/> Block user</button>
        <button className="danger" onClick={() => { if (window.confirm("Remove this chat room from your inbox?")) void removeChatRoom(); }}><Trash2 size={17}/> Delete chat room</button>
      </div>}
      <div className="chat-streak-banner"><AssetIcon src={iconAssets.chat}/><div><strong>{activeChat.streak ? activeChat.streak + " day chat streak" : "Your chat streak starts here"}</strong><span>Keep the conversation meaningful.</span></div></div>
      <div className="chat-messages" ref={chatMessagesRef}>
        {chatLoading ? <div className="empty-state-card">Loading messages…</div> : chatMessages.length === 0 ? <div className="empty-state-card"><MessageCircle size={22}/><strong>Say hello</strong><span>Start the conversation with a message.</span></div> : chatMessages.map(item => {
          const own = item.sender_id === currentUserId;
          const read = Boolean(own && activeChat.otherReadAt && new Date(activeChat.otherReadAt).getTime() >= new Date(item.created_at).getTime());
          const delivered = Boolean(own && (item.delivered_at || read));
          return <div className={`bubble ${own ? "sent" : "received"} ${selectedChatMessage === item.id ? "selected" : ""}`} key={item.id}
            onContextMenu={e => { e.preventDefault(); setSelectedChatMessage(item.id); }}
            onTouchStart={() => { const id = item.id; if (chatHoldTimer.current) window.clearTimeout(chatHoldTimer.current); chatHoldTimer.current = window.setTimeout(() => setSelectedChatMessage(id), 520); }}
            onTouchEnd={() => { if (chatHoldTimer.current) window.clearTimeout(chatHoldTimer.current); chatHoldTimer.current = null; }}
            onTouchMove={() => { if (chatHoldTimer.current) window.clearTimeout(chatHoldTimer.current); chatHoldTimer.current = null; }}
            >
            {item.deleted_at ? "Message deleted" : item.body}
            <span>{new Date(item.created_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}{item.edited_at && !item.deleted_at ? " · edited" : ""}{own && !item.deleted_at && (read ? <CheckCheck className="message-read-ticks" size={14}/> : <Check size={14} className="message-sent-tick"/>)}</span>
          </div>;
        })}
      </div>
      {selectedChatMessage && (() => { const item = chatMessages.find(row => row.id === selectedChatMessage); if (!item) return null; return <div className="message-action-sheet">
        <button onClick={() => { void navigator.clipboard?.writeText(item.body); setSelectedChatMessage(null); notify("Message copied"); }}><Copy size={16}/> Copy</button>
        {item.sender_id === currentUserId && !item.deleted_at && <button type="button" disabled={chatSending} onClick={e => { e.preventDefault(); e.stopPropagation(); setEditingMessageId(item.id); setMessage(item.body); setSelectedChatMessage(null); }}><Pencil size={16}/> Edit</button>}
        {item.sender_id === currentUserId && !item.deleted_at && <button type="button" className="danger" disabled={chatSending} onClick={e => { e.preventDefault(); e.stopPropagation(); void deleteChatMessage(item); }}><Trash2 size={16}/> Delete</button>}
        <button onClick={() => setSelectedChatMessage(null)}>Cancel</button>
      </div>; })()}
      <form className={`chat-input ${editingMessageId ? "is-editing" : ""}`} onSubmit={e=>{e.preventDefault(); const item = editingMessageId ? chatMessages.find(row => row.id === editingMessageId) : null; if (item) void editChatMessage(item); else void sendChatMessage();}}>
        {editingMessageId && <div className="chat-edit-label"><Pencil size={13}/><span>Editing message</span><button type="button" onClick={() => { setEditingMessageId(null); setMessage(""); }} aria-label="Cancel edit"><X size={15}/></button></div>}
        <div className="chat-compose-row">
          {!editingMessageId && <button type="button" className="plain-icon" onClick={()=>notify("Media messages coming soon")}><Plus/></button>}
          <textarea rows={1} value={message} onChange={e=>setMessage(e.target.value)} onKeyDown={e=>{if((e.key==="Enter"||e.keyCode===13)&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();const item=editingMessageId?chatMessages.find(row=>row.id===editingMessageId):null;if(item)void editChatMessage(item);else void sendChatMessage();}}} placeholder={editingMessageId ? "Edit message..." : "Message"} />
          <button className="send-button" type="submit" disabled={chatSending || !message.trim()}>{editingMessageId ? <Check size={18}/> : <Send size={18}/>}</button>
        </div>
      </form>
      {chatDetailsOpen && <div className="modal-backdrop" onClick={() => setChatDetailsOpen(false)}><section className="chat-details-modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">CONVERSATION</span><h2>{activeChat.name}</h2></div><button className="plain-icon" onClick={() => setChatDetailsOpen(false)} aria-label="Close details"><X size={19}/></button></div><div className="chat-details-person"><Avatar name={activeChat.name} initials={activeChat.initials} color={activeChat.color}/><div><strong>{activeChat.name}</strong><span>Mutual Space connection</span></div></div><div className="chat-details-streak"><AssetIcon src={iconAssets.chat}/><span><strong>{activeChat.streak} day chat streak</strong><small>Keep conversations kind and meaningful.</small></span></div><button className="connect-action full" onClick={() => setChatDetailsOpen(false)}>Done</button></section></div>}
    </div>
  );

  return (
    <div className={`app-shell ${tab === "Home" ? "home-shell" : ""} ${reducedMotion ? "reduced-motion-preview" : ""} ${theme === "light" ? "light-theme" : ""} ${profileEditOpen ? "profile-editing" : ""}`}>
      {tab !== "Home" && <header className="topbar"><div className="brand-lockup"><img src={brandLogo} alt="Mutual Space"/><div><strong>Mutual Space</strong><span>Your space to find your people.</span></div></div><div className="top-actions"><button className="streak-trigger" onClick={() => setStreakOpen(true)}><AssetIcon src={iconAssets.login}/><b>7</b></button><button className="coin-balance-button" onClick={() => setShopOpen(true)} aria-label="Coin balance"><Coins size={17}/><b>{coinBalance}</b></button><button className="shop-trigger" onClick={() => setShopOpen(true)} aria-label="Open item shop"><ShoppingBag size={19}/></button></div></header>}
      <main className={`main-content ${tab === "Home" ? "home-main" : ""}`}><div key={tab} className="nav-screen-enter">{content}</div></main>
      <nav className="bottom-nav">{nav.map(n=>{const Icon=n.icon;return <button key={n.name} className={tab===n.name?"active":""} onClick={()=>setTab(n.name)}>{n.name==="Profile"?<Avatar name="You" initials="Y" size="nav"/>:Icon&&<Icon size={20} strokeWidth={tab===n.name?2.4:1.8}/>}<span>{n.name}</span></button>})}</nav>
      {tab !== "Home" && <button className="floating-streak" onClick={() => setStreakOpen(true)}><AssetIcon src={iconAssets.login}/><span><b>7</b><small>day streak</small></span></button>}
      {shopOpen && <div className="shop-backdrop" onClick={()=>setShopOpen(false)}><section className="shop-panel" onClick={e=>e.stopPropagation()}><header className="shop-panel-head"><div><span className="eyebrow">MUTUAL SPACE</span><h2>Item Shop</h2><p>Use Coins to unlock profile items and more.</p></div><button className="plain-icon" onClick={()=>setShopOpen(false)} aria-label="Close shop"><X size={20}/></button></header><div className="shop-wallet"><Coins size={21}/><div><small>Your balance</small><strong>{coinBalance.toLocaleString()} Coins</strong></div></div>{shopItems.length ? <div className="shop-items-list">{shopItems.map(item=><article className="shop-item" key={item.id}><div className="shop-item-copy"><strong>{item.name}</strong><span>{item.description}</span><small>{item.price.toLocaleString()} Coins</small></div><button className="shop-buy-button" disabled={shopBuying!==null || coinBalance<item.price} onClick={()=>void purchaseShopItem(item.slug)}>{shopBuying===item.slug?"Buying…":coinBalance<item.price?"Not enough":"Buy"}</button></article>)}</div> : <div className="shop-coming-soon"><ShoppingBag size={25}/><strong>Something good is coming.</strong><span>New items will be released here. Stay tuned!</span></div>}</section></div>}
      {previewPerson && <div className="profile-sheet-backdrop" onClick={()=>setPreviewPerson(null)}><section className={`profile-bottom-sheet ${previewExpanded ? "expanded" : ""} ${sheetDragging ? "dragging" : ""}`} style={{ transform: `translate3d(0, ${sheetDragOffset}px, 0)` }} onClick={e=>e.stopPropagation()}><div className="sheet-drag-zone" onPointerDown={e=>{e.preventDefault();sheetPointerStart.current=e.clientY;setSheetDragging(true);setSheetDragOffset(0);e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(sheetPointerStart.current!==null){const delta=e.clientY-sheetPointerStart.current;setSheetDragOffset(Math.max(-220,Math.min(220,delta)));}}} onPointerUp={e=>{if(sheetPointerStart.current!==null){const delta=e.clientY-sheetPointerStart.current;if(delta < -45)setPreviewExpanded(true);else if(delta > 55){if(previewExpanded)setPreviewExpanded(false);else if(delta > 105)setPreviewPerson(null);}sheetPointerStart.current=null;setSheetDragging(false);setSheetDragOffset(0);}}} onPointerCancel={()=>{sheetPointerStart.current=null;setSheetDragging(false);setSheetDragOffset(0);}}><i/><span>{previewExpanded ? "Drag down to collapse" : "Drag up to expand"}</span><button className="plain-icon" onClick={()=>setPreviewPerson(null)}><X size={18}/></button></div><div className="sheet-profile-heading">{previewPerson.avatar ? <img className="sheet-profile-avatar-image" src={previewPerson.avatar} alt={`${previewPerson.name} profile photo`} onError={() => notify("Profile avatar could not be loaded.")}/> : <Avatar name={previewPerson.name} initials={previewPerson.initials} color={previewPerson.color} size="xl"/>}<div><h2>{previewPerson.name}</h2><span>{previewPerson.handle}</span></div><span className="age-pill">{previewPerson.gender}</span></div>{previewPerson.banner && <div className="sheet-profile-banner"><img src={previewPerson.banner} alt={`${previewPerson.name} profile banner`} onError={() => notify("Profile banner could not be loaded.")}/></div>}<p className="sheet-profile-bio">{previewPerson.bio}</p><div className="sheet-profile-section"><b>Categories</b><div className="tag-row">{previewPerson.categories.map(c=><span className="tag" key={c}>{c}</span>)}</div></div><div className="sheet-profile-section"><b>Interests & tags</b><div className="tag-row">{previewPerson.tags.map(t=><span className="tag" key={t}>{t}</span>)}</div></div><div className="sheet-profile-details"><div><Globe2 size={15}/><span>Language</span><b>{previewPerson.tags.includes("Bahasa") ? "Bahasa Indonesia" : "English & Bahasa"}</b></div><div><Sparkles size={15}/><span>Preferences</span><b>Collaborative storytelling</b></div><div><Clock3 size={15}/><span>Availability</span><b>Active recently</b></div></div><div className="sheet-profile-actions"><button className="connect-action" onClick={()=>void connectToProfile(previewPerson.id)}>Connect</button><button className="sheet-full-profile" onClick={()=>{setPreviewPerson(null);setFullProfile(previewPerson.name);}}>View full profile <ChevronRight size={15}/></button></div></section></div>}
      {streakOpen && <div className="modal-backdrop" onClick={()=>setStreakOpen(false)}><section className="streak-modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setStreakOpen(false)}><X size={19}/></button><AssetIcon src={iconAssets.login} className="streak-large"/><span className="eyebrow">YOUR DAILY MOMENTUM</span><h2>7 day streak</h2><p>Showing up regularly helps your community feel a little closer.</p><div className="week-days">{["M","T","W","T","F","S","S"].map((d,i)=><div className={i<5?"done":i===5?"today":""} key={i}><span>{d}</span><i>{i<5?<Check size={13}/>:i===5?<Flame size={13}/>:null}</i></div>)}</div><div className="streak-note"><Sparkles size={16}/> Your next milestone is 14 days.</div><button className="connect-action full" onClick={()=>setStreakOpen(false)}>Nice, got it</button></section></div>}
      {settingsOpen && <div className="modal-backdrop" onClick={()=>setSettingsOpen(false)}><section className="settings-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">MAKE IT YOURS</span><h2>Settings & privacy</h2></div><button className="plain-icon" onClick={()=>setSettingsOpen(false)}><X/></button></div><div className="settings-section"><b>APPEARANCE</b><div className="settings-row theme-setting-row"><span><strong>Theme</strong><small>Choose how Mutual Space looks.</small></span><div className="theme-switch"><button type="button" className={theme==="light"?"selected":""} onClick={()=>setTheme("light")}><span>☀</span> Light</button><button type="button" className={theme==="dark"?"selected":""} onClick={()=>setTheme("dark")}><span>☾</span> Dark</button></div></div><div className="settings-row"><span><strong>Reduced motion</strong><small>Use simpler transitions across the app.</small></span><input type="checkbox" checked={reducedMotion} onChange={e=>setReducedMotion(e.target.checked)}/></div></div><div className="settings-section"><b>NOTIFICATIONS</b><div className="settings-row"><span><strong>Push notifications</strong><small>Preview notification preferences.</small></span><input type="checkbox" checked={pushNotifications} onChange={e=>setPushNotifications(e.target.checked)}/></div></div><div className="settings-section"><b>PRIVACY</b><div className="settings-row"><span><strong>Show activity status</strong><small>Let connections see when you're recently active.</small></span><input type="checkbox" checked={showActivityStatus} onChange={e=>setShowActivityStatus(e.target.checked)}/></div><p className="modal-footnote">These controls are UI previews only. Account-level privacy enforcement will be handled in the backend.</p></div><button className="connect-action full" onClick={()=>setSettingsOpen(false)}>Done</button></section></div>}
      {profileActionsOpen && fullProfile && <div className="profile-action-popover full-profile-action-popover" onClick={e=>e.stopPropagation()}><button className="profile-action-item report" onClick={()=>{setProfileActionsOpen(false);setReportOpen(true);}}><span className="profile-action-icon"><Flag size={17}/></span><span><strong>Report profile</strong><small>Tell us what’s wrong</small></span></button><button className="profile-action-item danger" onClick={()=>{setProfileActionsOpen(false);setBlockConfirmOpen(true);}}><span className="profile-action-icon"><Ban size={17}/></span><span><strong>Block user</strong><small>Stop contact and discovery</small></span></button></div>}
      {reportOpen && <div className="modal-backdrop" onClick={()=>setReportOpen(false)}><section className="report-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">SAFETY FIRST</span><h2>Report profile</h2><p>Select the reason that best describes the issue.</p></div><button className="plain-icon" onClick={()=>setReportOpen(false)}><X/></button></div><div className="report-reasons">{["Inappropriate content","Harassment or bullying","Hate or discrimination","Spam or scam","Impersonation or fake profile","Underage safety concern","Other"].map(reason=><label className={reportReason===reason?"report-reason selected":"report-reason"} key={reason}><span>{reason}</span><input type="radio" name="report-reason" value={reason} checked={reportReason===reason} onChange={()=>setReportReason(reason)}/></label>)}</div><label className="report-details-label">Additional details <span>Optional</span><textarea value={reportDetails} onChange={e=>setReportDetails(e.target.value)} maxLength={500} placeholder="Share any context that may help our moderation team..."/></label><p className="modal-footnote">Please report only genuine concerns. If someone is in immediate danger, contact a trusted adult or local emergency services.</p><button className="connect-action full" onClick={()=>{setReportOpen(false);setReportDetails("");notify("Report submitted for review (UI preview)");}}>Submit report</button></section></div>}
      {blockConfirmOpen && <div className="modal-backdrop" onClick={()=>setBlockConfirmOpen(false)}><section className="block-confirm-modal" onClick={e=>e.stopPropagation()}><div className="block-confirm-icon"><Ban size={24}/></div><span className="eyebrow">YOUR SPACE, YOUR CHOICE</span><h2>Block {fullProfileData?.name || fullProfile || "this user"}?</h2><p>You won’t see each other in discovery or be able to message one another. You can unblock them later in settings.</p><div className="block-confirm-actions"><button className="profile-more-action" onClick={()=>setBlockConfirmOpen(false)}>Cancel</button><button className="block-confirm-button" onClick={()=>{const who=fullProfileData?.name || fullProfile || "Unknown";setBlockedProfiles(v=>v.includes(who)?v:[...v,who]);setBlockConfirmOpen(false);setFullProfile(null);notify("Profile blocked (UI preview)");}}>Block profile</button></div></section></div>}
      {commentPost !== null && <div className="modal-backdrop comment-backdrop" onClick={()=>setCommentPost(null)}><section className="comment-sheet" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">COMMUNITY</span><h2>Comments</h2></div><button className="plain-icon" onClick={()=>setCommentPost(null)}><X/></button></div><div className="comment-list"><div className="comment-item"><Avatar name={feed[commentPost]?.name || "Member"} initials={feed[commentPost]?.initials || "M"} color={feed[commentPost]?.color || "lavender"}/><div><strong>{feed[commentPost]?.name || "Community member"}</strong><p>Love this idea. Worldbuilding is always better when people share perspectives.</p><span>Earlier</span></div></div>{(commentsByPost[commentPost] || []).map((value,i)=><div className="comment-item" key={i}><Avatar name="You" initials="Y"/><div><strong>You</strong><p>{value}</p><span>Just now</span></div></div>)}</div><form className="comment-compose" onSubmit={e=>{e.preventDefault();if(commentDraft.trim()){setCommentsByPost(v=>({...v,[commentPost]:[...(v[commentPost]||[]),commentDraft.trim()]}));setCommentDraft("");}}}><input value={commentDraft} onChange={e=>setCommentDraft(e.target.value)} placeholder="Write a thoughtful comment..."/><button className="send-button" type="submit" disabled={!commentDraft.trim()}><Send size={17}/></button></form></section></div>}

      {postComposer && <div className="modal-backdrop" onClick={()=>setPostComposer(false)}><section className="composer-modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><h2>Create a post</h2><button className="plain-icon" onClick={()=>setPostComposer(false)}><X/></button></div><textarea value={postText} onChange={e=>setPostText(e.target.value)} placeholder="What would you like to share with your space?"/><div className="composer-bottom"><span><ImagePlus size={17}/> Add media <span className="muted">·</span> Add category</span><button className="connect-action" onClick={()=>{if(postText.trim()){setPostText("");setPostComposer(false);notify("Post published (demo)");}}}>Publish</button></div></section></div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
export default App;
