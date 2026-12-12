import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FilePlus2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  createEmptyCvContent,
  createEmptyCvDocument,
  type CvDocumentContent,
  type CvEntry,
  type CvTemplate,
} from "@shared/cv";
import { getCvFeedback } from "@shared/cv-feedback";

const emptyId = "00000000-0000-4000-8000-000000000000";

type EntryKey =
  | "education"
  | "experience"
  | "projects"
  | "volunteering"
  | "leadership";
type StringListKey = "qualifications" | "skills" | "achievements" | "interests";

function createEntry(): CvEntry {
  return {
    id:
      globalThis.crypto?.randomUUID?.() ??
      `entry-${Date.now()}-${Math.random()}`,
    title: "",
    organisation: "",
    startDate: "",
    endDate: "",
    description: "",
  };
}

function updateEntryList(
  content: CvDocumentContent,
  key: EntryKey,
  updater: (items: CvEntry[]) => CvEntry[]
): CvDocumentContent {
  return { ...content, [key]: updater(content[key]) };
}

function updateStringList(
  content: CvDocumentContent,
  key: StringListKey,
  updater: (items: string[]) => string[]
): CvDocumentContent {
  return { ...content, [key]: updater(content[key]) };
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <label className="cv-field">
      <span>{label}</span>
      {multiline ? (
        <textarea
          value={value}
          placeholder={placeholder}
          onChange={event => onChange(event.target.value)}
          rows={4}
        />
      ) : (
        <input
          value={value}
          placeholder={placeholder}
          onChange={event => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

function EntryEditor({
  title,
  hint,
  items,
  onChange,
}: {
  title: string;
  hint: string;
  items: CvEntry[];
  onChange: (items: CvEntry[]) => void;
}) {
  const update = (id: string, field: keyof CvEntry, value: string) => {
    onChange(
      items.map(item => (item.id === id ? { ...item, [field]: value } : item))
    );
  };
  const move = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <section className="cv-editor-section">
      <div className="cv-section-heading">
        <div>
          <h2>{title}</h2>
          <p>{hint}</p>
        </div>
        <button
          className="button button-outline button-small"
          onClick={() => onChange([...items, createEntry()])}
          type="button"
        >
          <Plus size={15} /> Add
        </button>
      </div>
      {items.length === 0 && (
        <p className="cv-empty-hint">
          Nothing here yet. Add an entry when you are ready.
        </p>
      )}
      <div className="cv-entry-list">
        {items.map((item, index) => (
          <div className="cv-entry-card" key={item.id}>
            <div className="cv-entry-topline">
              <strong>{item.title || `${title} entry ${index + 1}`}</strong>
              <div className="cv-entry-actions">
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Move entry up"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Move entry down"
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Remove ${title.toLowerCase()} entry`}
                  onClick={() =>
                    onChange(items.filter(entry => entry.id !== item.id))
                  }
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <div className="cv-form-grid cv-form-grid-two">
              <Field
                label="Title or role"
                value={item.title}
                placeholder="e.g. Library volunteer"
                onChange={value => update(item.id, "title", value)}
              />
              <Field
                label="Organisation, school or project"
                value={item.organisation}
                placeholder="e.g. Warwickshire Library"
                onChange={value => update(item.id, "organisation", value)}
              />
              <Field
                label="Start"
                value={item.startDate}
                placeholder="e.g. Sep 2024"
                onChange={value => update(item.id, "startDate", value)}
              />
              <Field
                label="End or present"
                value={item.endDate}
                placeholder="e.g. Present"
                onChange={value => update(item.id, "endDate", value)}
              />
            </div>
            <Field
              label="What did you do or learn?"
              value={item.description}
              placeholder="Describe the actions you took and what they show about your skills."
              multiline
              onChange={value => update(item.id, "description", value)}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function StringListEditor({
  title,
  hint,
  items,
  onChange,
  placeholder,
}: {
  title: string;
  hint: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
}) {
  return (
    <section className="cv-editor-section">
      <div className="cv-section-heading">
        <div>
          <h2>{title}</h2>
          <p>{hint}</p>
        </div>
        <button
          className="button button-outline button-small"
          type="button"
          onClick={() => onChange([...items, ""])}
        >
          <Plus size={15} /> Add
        </button>
      </div>
      {items.length === 0 && (
        <p className="cv-empty-hint">Add a few examples when you are ready.</p>
      )}
      <div className="cv-string-list">
        {items.map((item, index) => (
          <div className="cv-string-row" key={`${index}-${item}`}>
            <input
              value={item}
              placeholder={placeholder}
              onChange={event =>
                onChange(
                  items.map((current, currentIndex) =>
                    currentIndex === index ? event.target.value : current
                  )
                )
              }
            />
            <button
              className="icon-button"
              type="button"
              aria-label={`Remove ${title.toLowerCase()} item`}
              onClick={() =>
                onChange(
                  items.filter((_, currentIndex) => currentIndex !== index)
                )
              }
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

function PreviewSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="cv-preview-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function PreviewEntries({ items }: { items: CvEntry[] }) {
  return (
    <div className="cv-preview-entries">
      {items.map(item => (
        <div className="cv-preview-entry" key={item.id}>
          <div className="cv-preview-entry-heading">
            <strong>{item.title}</strong>
            <span>
              {[item.startDate, item.endDate].filter(Boolean).join(" – ")}
            </span>
          </div>
          {item.organisation && (
            <div className="cv-preview-organisation">{item.organisation}</div>
          )}
          {item.description && <p>{item.description}</p>}
        </div>
      ))}
    </div>
  );
}

function CvPreview({
  content,
  template,
}: {
  content: CvDocumentContent;
  template: CvTemplate;
}) {
  const { contactDetails } = content;
  const hasContact = [
    contactDetails.email,
    contactDetails.phone,
    contactDetails.location,
    contactDetails.website,
  ].some(Boolean);
  return (
    <div className={`cv-preview-shell cv-template-${template}`}>
      <article className="cv-preview" aria-label="Live CV preview">
        <header className="cv-preview-header">
          <h1>{contactDetails.fullName || "Your name"}</h1>
          {hasContact && (
            <p className="cv-preview-contact">
              {[
                contactDetails.email,
                contactDetails.phone,
                contactDetails.location,
                contactDetails.website,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </p>
          )}
        </header>
        {content.personalProfile && (
          <PreviewSection title="Profile">
            <p>{content.personalProfile}</p>
          </PreviewSection>
        )}
        {content.skills.length > 0 && (
          <PreviewSection title="Skills">
            <div className="cv-preview-pills">
              {content.skills.filter(Boolean).map(skill => (
                <span key={skill}>{skill}</span>
              ))}
            </div>
          </PreviewSection>
        )}
        {content.experience.length > 0 && (
          <PreviewSection title="Experience">
            <PreviewEntries items={content.experience} />
          </PreviewSection>
        )}
        {content.projects.length > 0 && (
          <PreviewSection title="Projects">
            <PreviewEntries items={content.projects} />
          </PreviewSection>
        )}
        {content.volunteering.length > 0 && (
          <PreviewSection title="Volunteering">
            <PreviewEntries items={content.volunteering} />
          </PreviewSection>
        )}
        {content.leadership.length > 0 && (
          <PreviewSection title="Leadership">
            <PreviewEntries items={content.leadership} />
          </PreviewSection>
        )}
        {content.education.length > 0 && (
          <PreviewSection title="Education">
            <PreviewEntries items={content.education} />
          </PreviewSection>
        )}
        {content.qualifications.length > 0 && (
          <PreviewSection title="Qualifications">
            <ul>
              {content.qualifications.filter(Boolean).map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </PreviewSection>
        )}
        {content.achievements.length > 0 && (
          <PreviewSection title="Achievements">
            <ul>
              {content.achievements.filter(Boolean).map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </PreviewSection>
        )}
        {content.interests.length > 0 && (
          <PreviewSection title="Interests">
            <p>{content.interests.filter(Boolean).join(" · ")}</p>
          </PreviewSection>
        )}
      </article>
    </div>
  );
}

export default function CvBuilder() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const documents = trpc.cv.list.useQuery();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState("My CV");
  const [template, setTemplate] = useState<CvTemplate>("clean");
  const [content, setContent] = useState<CvDocumentContent>(() =>
    createEmptyCvContent()
  );
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState("Choose a CV to begin");
  const hydrated = useRef(false);

  const activeDocument = trpc.cv.get.useQuery(
    { id: activeId ?? emptyId },
    { enabled: Boolean(activeId) }
  );
  const createDocument = trpc.cv.create.useMutation({
    onSuccess: document => {
      setActiveId(document.id);
      utils.cv.list.invalidate();
      toast.success("Your CV is ready to edit.");
    },
    onError: error => toast.error(error.message),
  });
  const updateDocument = trpc.cv.update.useMutation({
    onSuccess: () => {
      setDirty(false);
      setSaveState("Saved just now");
      utils.cv.list.invalidate();
    },
    onError: error => {
      setSaveState("Save failed");
      toast.error(error.message);
    },
  });
  const deleteDocument = trpc.cv.delete.useMutation({
    onSuccess: () => {
      setActiveId(null);
      setContent(createEmptyCvContent());
      setTitle("My CV");
      setDirty(false);
      setSaveState("Choose a CV to begin");
      utils.cv.list.invalidate();
      toast.success("CV deleted.");
    },
    onError: error => toast.error(error.message),
  });
  const mutateUpdate = updateDocument.mutate;

  useEffect(() => {
    if (!activeId && documents.data?.length) setActiveId(documents.data[0].id);
  }, [activeId, documents.data]);

  useEffect(() => {
    if (!activeDocument.data) return;
    setTitle(activeDocument.data.title);
    setTemplate(activeDocument.data.template as CvTemplate);
    setContent(activeDocument.data.content as CvDocumentContent);
    setDirty(false);
    setSaveState("Saved");
    hydrated.current = true;
  }, [activeDocument.data]);

  useEffect(() => {
    if (!activeId || !hydrated.current || !dirty) return;
    setSaveState("Saving soon…");
    const timer = window.setTimeout(() => {
      mutateUpdate({ id: activeId, title, template, content });
    }, 850);
    return () => window.clearTimeout(timer);
  }, [activeId, content, dirty, template, title, mutateUpdate]);

  const fullName = useMemo(() => {
    const metadata = user?.user_metadata as { name?: string } | undefined;
    return metadata?.name ?? "";
  }, [user?.user_metadata]);

  const updateContent = (next: CvDocumentContent) => {
    setContent(next);
    setDirty(true);
  };

  const startBlank = () => {
    createDocument.mutate(createEmptyCvDocument(fullName));
  };

  const saveNow = () => {
    if (!activeId) return;
    updateDocument.mutate({ id: activeId, title, template, content });
  };

  if (documents.isLoading) {
    return (
      <main className="container-wide platform-main" role="status" aria-busy="true">
        <p className="field-hint">Loading your CVs…</p>
      </main>
    );
  }
  if (documents.isError) {
    return (
      <main className="container-wide platform-main">
        <h1>We could not load your CVs</h1>
        <p>Your saved documents have not been changed.</p>
        <button className="button button-primary" type="button" onClick={() => void documents.refetch()}>Try again</button>
      </main>
    );
  }
  if (activeId && activeDocument.isLoading) {
    return <main className="container-wide platform-main" role="status" aria-busy="true"><p>Loading your selected CV…</p></main>;
  }
  if (activeId && activeDocument.isError) {
    return (
      <main className="container-wide platform-main">
        <h1>We could not open this CV</h1>
        <p>The document is still in your account. Retry loading it or choose another CV.</p>
        <button className="button button-primary" type="button" onClick={() => void activeDocument.refetch()}>Try again</button>
      </main>
    );
  }

  return (
    <div className="cv-page platform-page">
      <header className="platform-header cv-page-header">
        <div className="container-wide platform-header-inner">
          <Link href="/tools" className="back-link cv-back-link">
            <ArrowLeft size={15} /> Back to tools
          </Link>
          <strong className="cv-page-brand">
            Empower<span>18</span> CV builder
          </strong>
          <div className="cv-header-actions">
            {activeId && (
              <span className="cv-save-state" aria-live="polite">
                {saveState}
              </span>
            )}
            <button
              className="button button-outline button-small"
              type="button"
              disabled={!activeId || updateDocument.isPending}
              onClick={saveNow}
            >
              <Save size={15} /> Save
            </button>
            <button
              className="button button-primary button-small"
              type="button"
              disabled={!activeId}
              onClick={() => window.print()}
            >
              <Download size={15} /> Save as PDF
            </button>
          </div>
        </div>
      </header>
      <main className="container-wide cv-main">
        <div className="cv-intro">
          <div>
            <p className="eyebrow">Your experience counts</p>
            <h1>Build a CV from what you have already done.</h1>
            <p>
              Keep it truthful, editable and yours. You can add school, home,
              volunteering, projects and part-time work when they help show your
              strengths.
            </p>
          </div>
          <div className="cv-privacy-note">
            <Check size={16} /> Private to you. Empower18 does not send
            applications or share your CV.
          </div>
        </div>
        {!activeId ? (
          <div className="cv-start-layout">
            <section className="cv-start-card panel">
              <FilePlus2 size={28} />
              <h2>Start your first CV</h2>
              <p>
                Begin with a blank, structured document. You can save more than
                one version for different applications.
              </p>
              <button
                className="button button-primary"
                type="button"
                onClick={startBlank}
                disabled={createDocument.isPending}
              >
                <Plus size={16} />{" "}
                {createDocument.isPending ? "Creating…" : "Create a CV"}
              </button>
            </section>
            {documents.data && documents.data.length > 0 && (
              <div className="cv-document-list">
                <h2>Your CVs</h2>
                {documents.data.map(document => (
                  <button
                    className="cv-document-card"
                    key={document.id}
                    type="button"
                    onClick={() => setActiveId(document.id)}
                  >
                    <span>
                      <strong>{document.title}</strong>
                      <small>
                        {document.template} template · updated{" "}
                        {new Intl.DateTimeFormat("en-GB", {
                          dateStyle: "medium",
                        }).format(new Date(document.updatedAt))}
                      </small>
                    </span>
                    <ArrowLeft size={16} />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="cv-workspace">
            <aside className="cv-sidebar">
              <div className="cv-sidebar-heading">
                <span className="eyebrow">My CVs</span>
                <button
                  className="icon-button"
                  type="button"
                  aria-label="Create another CV"
                  onClick={startBlank}
                >
                  <Plus size={17} />
                </button>
              </div>
              <div className="cv-document-list">
                {documents.data?.map(document => (
                  <button
                    className={
                      document.id === activeId
                        ? "cv-document-card active"
                        : "cv-document-card"
                    }
                    key={document.id}
                    type="button"
                    onClick={() => {
                      setActiveId(document.id);
                      hydrated.current = false;
                    }}
                  >
                    <span>
                      <strong>{document.title}</strong>
                      <small>{document.template} template</small>
                    </span>
                    <ArrowLeft size={15} />
                  </button>
                ))}
              </div>
              <p className="field-hint">
                Autosave is on. Use Save as PDF when you are ready to print or
                download your CV.
              </p>
            </aside>
            <section className="cv-editor">
              <div className="cv-editor-toolbar">
                <label className="cv-title-field">
                  <span>Document name</span>
                  <input
                    value={title}
                    onChange={event => {
                      setTitle(event.target.value);
                      setDirty(true);
                    }}
                  />
                </label>
                <label className="cv-title-field">
                  <span>Preview template</span>
                  <select
                    value={template}
                    onChange={event => {
                      setTemplate(event.target.value as CvTemplate);
                      setDirty(true);
                    }}
                  >
                    <option value="clean">Clean</option>
                    <option value="classic">Classic</option>
                    <option value="compact">Compact</option>
                  </select>
                </label>
              </div>
              <section className="cv-editor-section">
                <div className="cv-section-heading">
                  <div>
                    <h2>Profile and contact</h2>
                    <p>
                      Only include contact details you are comfortable using on
                      an application.
                    </p>
                  </div>
                </div>
                <div className="cv-form-grid cv-form-grid-two">
                  <Field
                    label="Name"
                    value={content.contactDetails.fullName}
                    placeholder="Your name"
                    onChange={value =>
                      updateContent({
                        ...content,
                        contactDetails: {
                          ...content.contactDetails,
                          fullName: value,
                        },
                      })
                    }
                  />
                  <Field
                    label="Email"
                    value={content.contactDetails.email}
                    placeholder="you@example.com"
                    onChange={value =>
                      updateContent({
                        ...content,
                        contactDetails: {
                          ...content.contactDetails,
                          email: value,
                        },
                      })
                    }
                  />
                  <Field
                    label="Phone"
                    value={content.contactDetails.phone}
                    placeholder="Optional"
                    onChange={value =>
                      updateContent({
                        ...content,
                        contactDetails: {
                          ...content.contactDetails,
                          phone: value,
                        },
                      })
                    }
                  />
                  <Field
                    label="Town or area"
                    value={content.contactDetails.location}
                    placeholder="e.g. Warwick"
                    onChange={value =>
                      updateContent({
                        ...content,
                        contactDetails: {
                          ...content.contactDetails,
                          location: value,
                        },
                      })
                    }
                  />
                  <Field
                    label="Website or portfolio"
                    value={content.contactDetails.website}
                    placeholder="Optional"
                    onChange={value =>
                      updateContent({
                        ...content,
                        contactDetails: {
                          ...content.contactDetails,
                          website: value,
                        },
                      })
                    }
                  />
                  <Field
                    label="Short profile"
                    value={content.personalProfile}
                    placeholder="What are you interested in, and what would you like to contribute?"
                    multiline
                    onChange={value =>
                      updateContent({ ...content, personalProfile: value })
                    }
                  />
                </div>
              </section>
              <StringListEditor
                title="Skills"
                hint="Choose specific skills and add evidence in your experience below."
                items={content.skills}
                onChange={items =>
                  updateContent(
                    updateStringList(content, "skills", () => items)
                  )
                }
                placeholder="e.g. Organising events"
              />
              <EntryEditor
                title="Experience"
                hint="Paid work, caring responsibilities, school roles and other useful experience all count."
                items={content.experience}
                onChange={items =>
                  updateContent(
                    updateEntryList(content, "experience", () => items)
                  )
                }
              />
              <EntryEditor
                title="Projects"
                hint="Show what you made, solved, researched or improved."
                items={content.projects}
                onChange={items =>
                  updateContent(
                    updateEntryList(content, "projects", () => items)
                  )
                }
              />
              <EntryEditor
                title="Volunteering"
                hint="Include community, charity, school or informal volunteering."
                items={content.volunteering}
                onChange={items =>
                  updateContent(
                    updateEntryList(content, "volunteering", () => items)
                  )
                }
              />
              <EntryEditor
                title="Leadership"
                hint="Add moments where you supported others, took responsibility or brought people together."
                items={content.leadership}
                onChange={items =>
                  updateContent(
                    updateEntryList(content, "leadership", () => items)
                  )
                }
              />
              <EntryEditor
                title="Education"
                hint="Add current or completed courses and the subjects most relevant to your next step."
                items={content.education}
                onChange={items =>
                  updateContent(
                    updateEntryList(content, "education", () => items)
                  )
                }
              />
              <StringListEditor
                title="Qualifications"
                hint="List qualifications, predicted grades or certificates. Do not add anything you have not earned or been told to expect."
                items={content.qualifications}
                onChange={items =>
                  updateContent(
                    updateStringList(content, "qualifications", () => items)
                  )
                }
                placeholder="e.g. GCSE English — Grade 6"
              />
              <StringListEditor
                title="Achievements"
                hint="Use short, factual examples from school, home, work, sport or hobbies."
                items={content.achievements}
                onChange={items =>
                  updateContent(
                    updateStringList(content, "achievements", () => items)
                  )
                }
                placeholder="e.g. Completed a sponsored walk for a local charity"
              />
              <StringListEditor
                title="Interests"
                hint="Add interests that help someone understand you or start a useful conversation."
                items={content.interests}
                onChange={items =>
                  updateContent(
                    updateStringList(content, "interests", () => items)
                  )
                }
                placeholder="e.g. Photography"
              />
              <section className="cv-editor-section" aria-labelledby="cv-feedback-title">
                <div className="cv-section-heading">
                  <div>
                    <h2 id="cv-feedback-title">CV checklist</h2>
                    <p>Simple prompts based on the sections in this document. No AI or external review is used.</p>
                  </div>
                </div>
                <ul className="cv-feedback-list">
                  {getCvFeedback(content).map(item => (
                    <li key={item.id}>
                      <strong>{item.tone === "consider" ? "Consider" : "Helpful prompt"}:</strong> {item.message}
                    </li>
                  ))}
                </ul>
              </section>
              <div className="cv-danger-zone">
                <div>
                  <strong>Delete this CV</strong>
                  <p>
                    This permanently removes this document from your account. It
                    does not submit or withdraw any application.
                  </p>
                </div>
                <button
                  className="button button-outline danger-button"
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm("Delete this CV? This cannot be undone.")
                    )
                      deleteDocument.mutate({ id: activeId });
                  }}
                  disabled={deleteDocument.isPending}
                >
                  <Trash2 size={15} /> Delete
                </button>
              </div>
            </section>
            <aside className="cv-preview-column">
              <div className="cv-preview-heading">
                <span className="eyebrow">Live preview</span>
                <small>Print view is formatted for A4</small>
              </div>
              <CvPreview content={content} template={template} />
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
