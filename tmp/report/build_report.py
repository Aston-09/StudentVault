from pathlib import Path
from xml.sax.saxutils import escape
from PIL import Image as PILImage
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
import json, re, math

ROOT = Path(__file__).resolve().parents[2]
TMP = ROOT / 'tmp' / 'report'
OUT = ROOT / 'output' / 'report'
OUT.mkdir(parents=True, exist_ok=True)
FONTS = Path('C:/Windows/Fonts')
for name, file in [('Body','segoeui.ttf'),('BodyBold','segoeuib.ttf'),('BodyItalic','segoeuii.ttf'),('Display','georgia.ttf'),('DisplayBold','georgiab.ttf'),('Mono','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(FONTS/file)))
pdfmetrics.registerFontFamily('Body',normal='Body',bold='BodyBold',italic='BodyItalic',boldItalic='BodyBold')
pdfmetrics.registerFontFamily('Display',normal='Display',bold='DisplayBold',italic='Display',boldItalic='DisplayBold')
W,H=A4
M=48
CW=W-2*M
TEAL=colors.HexColor('#112c31')
PEACH=colors.HexColor('#e6ba91')
LAV=colors.HexColor('#c2b8df')
INK=colors.HexColor('#172528')
MUTED=colors.HexColor('#536364')
PALE=colors.HexColor('#f1f5f4')
LINE=colors.HexColor('#d9d9d9')
WHITE=colors.white
PDF=OUT/'Student_Vault_Project_Report.pdf'
c=canvas.Canvas(str(PDF),pagesize=A4,pageCompression=1)
c.setTitle('Student Vault Project Report')
c.setAuthor('Student Vault Project Team')
c.setSubject('DBMS project report covering features, architecture, relational design, security and validation')
c.setKeywords('Student Vault, DBMS, PostgreSQL, Supabase, project report')
page_no=0
y=0
page_manifest=[]
all_prose=[]

def pstyle(size=11,leading=15.4,color=INK,font='Body'):
    return ParagraphStyle('text',fontName=font,fontSize=size,leading=leading,textColor=color,spaceAfter=0,allowWidows=0,allowOrphans=0)

def drawpara(txt,x,top,width,size=11,leading=15.4,color=INK,font='Body'):
    p=Paragraph(txt,pstyle(size,leading,color,font))
    _,h=p.wrap(width,1000)
    p.drawOn(c,x,H-top-h)
    return h

def para(txt,gap=9,size=11,leading=15.4):
    global y
    all_prose.append(re.sub('<[^>]+>','',txt))
    y+=drawpara(txt,M,y,CW,size,leading)+gap
    check()

def small(txt,gap=8):
    global y
    all_prose.append(re.sub('<[^>]+>','',txt))
    y+=drawpara(txt,M,y,CW,9.1,12.5,MUTED)+gap
    check()

def sub(txt):
    global y
    y+=5
    y+=drawpara(txt,M,y,CW,13.1,17,colors.black,'BodyBold')+6

def check():
    if y>H-58:
        raise RuntimeError(f'Page {page_no} overflows at {y:.1f} (limit {H-58:.1f})')

def footer():
    c.setFillColor(colors.black)
    c.setFont('Body',8)
    c.drawString(M,29,'STUDENT VAULT  /  DBMS PROJECT REPORT')
    c.drawRightString(W-M,29,f'{page_no:02d} / 12')

def page(title,kicker='PROJECT REPORT',subtitle=None):
    global y,page_no
    if page_no:
        footer();c.showPage()
    page_no+=1
    c.setFillColor(PEACH);c.rect(M,H-40,25,4,stroke=0,fill=1)
    c.setFillColor(colors.black);c.setFont('Body',8.1)
    c.drawString(M+36,H-39,kicker)
    c.setFont('Display',24)
    c.drawString(M,H-91,title)
    y=111
    if subtitle:
        y+=drawpara(subtitle,M,y,CW,10.2,14,MUTED)+14
    else:y+=14
    c.bookmarkPage(f'page{page_no}')
    c.addOutlineEntry(title,f'page{page_no}',level=0,closed=False)
    page_manifest.append({'page':page_no,'title':title})

def table(headers,rows,widths,size=9.6):
    global y
    data=[[Paragraph(escape(v),pstyle(size,12.6,WHITE,'BodyBold')) for v in headers]]
    data += [[Paragraph(v,pstyle(size,12.6)) for v in row] for row in rows]
    t=Table(data,colWidths=widths,hAlign='LEFT',repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND',(0,0),(-1,0),TEAL),('ROWBACKGROUNDS',(0,1),(-1,-1),[WHITE,PALE]),
        ('BOX',(0,0),(-1,-1),0.5,LINE),('INNERGRID',(0,0),(-1,-1),0.5,LINE),
        ('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),
        ('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),
        ('VALIGN',(0,0),(-1,-1),'MIDDLE')]))
    _,h=t.wrap(CW,1000);t.drawOn(c,M,H-y-h);y+=h+12;check()

def crop(name,box):
    dest=TMP/(name+'-crop.png')
    PILImage.open(TMP/(name+'.png')).crop(box).save(dest)
    return dest

def figure(path,caption,width=CW,height=None):
    global y
    im=PILImage.open(path)
    if height is not None:width=min(width,height*im.width/im.height)
    height=width*im.height/im.width
    c.drawImage(ImageReader(im),M+(CW-width)/2,H-y-height,width,height,mask='auto')
    y+=height+7
    y+=drawpara(caption,M,y,CW,8.6,11.7,MUTED)+12
    check()

def arrow(points,label=None,labelxy=None,dashed=False):
    c.setStrokeColor(MUTED);c.setLineWidth(.8)
    c.setDash(3,2) if dashed else c.setDash()
    p=c.beginPath();p.moveTo(M+points[0][0],H-points[0][1])
    for x,t in points[1:]:p.lineTo(M+x,H-t)
    c.drawPath(p);c.setDash()
    x0,t0=points[-2];x1,t1=points[-1]
    a=math.atan2(t1-t0,x1-x0)
    p=c.beginPath();p.moveTo(M+x1,H-t1)
    for s in [-1,1]:
        xx=x1-5*math.cos(a)+s*2.5*math.sin(a)
        tt=t1-5*math.sin(a)-s*2.5*math.cos(a)
        p.lineTo(M+xx,H-tt);p.moveTo(M+x1,H-t1)
    c.drawPath(p)
    if label and labelxy:
        xx,tt=labelxy
        textw=pdfmetrics.stringWidth(label,'Body',8.1)
        c.setFillColor(WHITE);c.rect(M+xx-3,H-tt-3,textw+6,12,stroke=0,fill=1)
        c.setFillColor(MUTED);c.setFont('Body',8.1);c.drawString(M+xx,H-tt,label)

def box(x,top,w,h,title,fields=None,ref=False,fontsize=9.2):
    c.setFillColor(WHITE);c.setStrokeColor(LINE);c.setLineWidth(.65)
    c.roundRect(M+x,H-top-h,w,h,4,stroke=1,fill=1)
    titlelines=title.split('\n')
    hh=23+(len(titlelines)-1)*11
    c.setFillColor(PALE if ref else TEAL)
    c.rect(M+x+.4,H-top-hh,w-.8,hh-.4,stroke=0,fill=1)
    for i,line in enumerate(titlelines):
        if pdfmetrics.stringWidth(line,'BodyBold',fontsize)>w-16:
            raise RuntimeError(f'Diagram title is too wide: {title}')
        c.setFont('BodyBold',fontsize);c.setFillColor(INK if ref else WHITE)
        c.drawString(M+x+8,H-top-15-i*11,line)
    if fields:
        body_h=drawpara('<br/>'.join(fields),M+x+8,top+hh+5,w-16,8.8,11.7,INK)
        if hh+5+body_h>h-2:
            raise RuntimeError(f'Diagram fields overflow: {title}')

def flowbox(x,top,w,h,title,body):
    c.setFillColor(PALE);c.setStrokeColor(LINE)
    c.roundRect(M+x,H-top-h,w,h,5,stroke=1,fill=1)
    drawpara(title,M+x+10,top+9,w-20,10.6,14,colors.black,'BodyBold')
    drawpara(body,M+x+10,top+28,w-20,9.2,12.2,MUTED)

def core_er():
    global y
    t=y
    for pts,lab,xy in [
        ([(177,t+35),(73,t+35),(73,t+104)],'1 : N',(91,t+33)),
        ([(322,t+35),(427,t+35),(427,t+104)],'1 : N',(345,t+33)),
        ([(215,t+81),(215,t+189),(73,t+189),(73,t+218)],'1 : N',(154,t+187)),
        ([(287,t+81),(287,t+184),(465,t+184),(465,t+218)],'1 : N',(339,t+182)),
        ([(427,t+165),(427,t+218)],'1 : N',(434,t+196)),
        ([(146,t+257),(177,t+257)],'1 : N',(145,t+247))
    ]:arrow(pts,lab,xy)
    box(177,t,145,81,'STUDENT',['PK student_id','UQ student_code, email','first_name, last_name, department'])
    box(0,t+104,146,61,'STUDENT_PHONE',['PK/FK student_id','PK phone'])
    box(354,t+104,145,61,'CATEGORY',['PK/FK student_id','PK category_name'])
    box(0,t+218,146,84,'PROJECT',['PK project_id; FK student_id','title, dates, description','file_path, cover_path, project_url'])
    box(177,t+218,145,84,'USES',['PK/FK project_id','PK technology_name','role'])
    box(354,t+218,145,84,'CERTIFICATE',['PK certificate_id; FK student_id','FK category_name; title, issuer','issue_date, description, file_path'])
    y+=314
    small('Figure 8. Portfolio ER model. Labels show one-to-many relationships; a parent can have zero child rows. PK = primary key, FK = foreign key, UQ = unique key.',gap=10)

def community_er():
    global y
    t=y
    # Main relationships; composite and cross-module links are stated below the figure.
    arrow([(73,t+67),(73,t+108)],'1 : N',(80,t+92))
    arrow([(149,t+35),(249,t+35),(249,t+108)],'1 : N',(181,t+32))
    arrow([(350,t+38),(335,t+38),(335,t+90),(278,t+90),(278,t+108)],'1 : N',(289,t+87))
    arrow([(425,t+67),(425,t+108)],'1 : N',(432,t+92))
    arrow([(149,t+48),(164,t+48),(164,t+94),(386,t+94),(386,t+108)])
    arrow([(73,t+185),(73,t+241)],'1 : N',(80,t+218))
    arrow([(119,t+185),(119,t+211),(202,t+211),(202,t+241)],'1 : N',(145,t+208))
    arrow([(249,t+185),(249,t+241)],'1 : N',(256,t+220))
    arrow([(214,t+320),(214,t+344),(112,t+344),(112,t+364)],'1 : N',(145,t+341))
    arrow([(285,t+320),(285,t+344),(388,t+344),(388,t+364)],'1 : N',(326,t+341))
    box(0,t,149,67,'ORGANISATION',['PK id; UQ invite_code','FK owner_id; name, type, statuses'])
    box(350,t,149,67,'STUDENT',['PK student_id','Referenced from Figure 8'],True)
    box(0,t+108,149,77,'ORGANISATION_GROUP',['PK id; FK organisation_id','name, description, created_at'])
    box(175,t+108,149,77,'ORGANISATION_MEMBER',['PK/FK organisation_id','PK/FK student_id; role, joined_at'])
    box(350,t+108,149,77,'ORGANISATION_INVITATION',['PK/FK organisation_id','PK/FK student_id; role, created_at'],fontsize=8.2)
    box(0,t+241,149,79,'ORGANISATION_GROUP_\nINVITATION',['PK/FK group_id, student_id','FK organisation_id, invited_by'],fontsize=8.5)
    box(175,t+241,149,79,'ORGANISATION_GROUP_\nMEMBER',['PK/FK group_id, student_id','FK organisation_id; role, joined_at'],fontsize=8.5)
    box(0,t+364,234,66,'ORGANISATION_GROUP_CERTIFICATE',['PK/FK group_id, certificate_id; FK student_id'],fontsize=8.5)
    box(265,t+364,234,66,'ORGANISATION_GROUP_PROJECT',['PK/FK group_id, project_id; FK student_id'],fontsize=8.5)
    y+=443
    small('Figure 9. Organisation and group ER model. Connectors show principal relationships; composite ownership links and cross-page references are detailed below.',gap=9)

def verification_er():
    global y
    t=y
    arrow([(150,t+35),(280,t+35)],'1 : N',(200,t+28))
    arrow([(150,t+55),(215,t+55),(215,t+171),(280,t+171)],'1 : N',(223,t+166))
    arrow([(150,t+197),(280,t+197)],'1 : N',(197,t+190))
    arrow([(75,t+145),(75,t+118),(387,t+118),(387,t+100)],'1 : N',(199,t+115))
    arrow([(150,t+299),(280,t+299)],'1 : 0..1',(198,t+292))
    box(0,t,150,80,'ORGANISATION',['PK id','Domain and identity summary'],True)
    box(280,t,219,100,'DOMAIN_VERIFICATION',['PK verification_id; FK organisation_id','FK created_by; domain, token hash','method, status, expiry, verification time'])
    box(0,t+145,150,80,'STUDENT',['PK student_id','Submitter, reviewer or creator'],True)
    box(280,t+145,219,112,'ORGANISATION_VERIFICATION',['PK request_id; FK organisation_id','FK submitted_by, reviewed_by','mode, proof path, URL, reference','notes, status, submission/review times'])
    box(0,t+280,150,57,'AUTH USERS',['PK id'],True)
    box(280,t+280,219,57,'PLATFORM_ADMIN',['PK/FK user_id; email, created_at'])
    y+=342
    small('Figure 10. Verification ER model. AUTH USERS is Supabase-managed. The student UUID is mapped to the authenticated user by application logic and the signup trigger; STUDENT has no declared FK to auth.users.',gap=8)

# 01 Cover with useful front matter instead of a blank title sheet.
page('Student Vault','DATABASE MANAGEMENT SYSTEMS','Academic portfolio and organisation management')
c.setFont('Display',16);c.setFillColor(colors.black)
c.drawString(M,H-y-14,'Project Report')
y+=40
hero=PILImage.open(ROOT/'public/artwork/campus-hd.webp')
ratio=CW/170
desired=(int(hero.width),int(hero.width/ratio))
top=max(0,int((hero.height-desired[1])*.45))
hero=hero.crop((0,top,hero.width,min(hero.height,top+desired[1])))
c.drawImage(ImageReader(hero),M,H-y-170,CW,170,mask='auto');y+=193
sub('Abstract')
para('Student Vault brings a student\'s certificates, project work and academic profile into one web application. Students maintain their own collection and share it through college, university or company organisations. Groups organise selected work within these shared spaces, while separate domain and identity checks support organisation verification.')
para('The application uses React and Supabase with a PostgreSQL relational database, authenticated access and private file storage. This report explains the implemented features, system workflow, entity relationships, database constraints and validation results.')
sub('Report guide')
table(['Topic','Pages'],[
    ['Purpose and system architecture','2-3'],
    ['Personal vault, organisations and verification','4-7'],
    ['ER models and relational database design','8-10'],
    ['Security, SQL operations and validation','11-12'],
],[CW-68,68],10)
small('Project reviewed on 30 November 2026')

# 02 Introduction, problem, scope and dashboard.
page('Project overview','01  PURPOSE AND SCOPE')
para('Students often keep certificates in downloads folders, project files in separate drives and portfolio links in messages. Preparing a record for a course, club or placement review then requires collecting the same information again. Student Vault keeps those records together and connects them to shared academic and professional spaces.')
sub('Objectives')
para('Maintain an organised personal portfolio; describe each project through its timeline, technologies and contribution; support organisation membership and group collections; and enforce ownership, role boundaries and file access in the database.')
figure(crop('dashboard',(0,88,1518,956)),'Figure 1. The live dashboard brings collections, recent records and organisation access into the student workspace.',height=277)
sub('Scope and requirements')
para('A student needs a browser, an internet connection and an account. The personal workspace provides certificate and project collections, profile settings and account recovery. Shared spaces add organisation registration, invitations, a member directory, group participation and verification. Owners and administrators manage their own organisations; platform administrators handle verification review.',gap=8)

# 03 Architecture and two compact workflow diagrams.
page('Architecture and workflow','02  SYSTEM DESIGN')
para('Student Vault is a React single-page application. The browser talks to Supabase Auth, database APIs, stored procedures and Storage. Organisation rules are enforced in PostgreSQL functions; two server-side Edge Functions generate domain tokens and check DNS records. The live frontend is hosted on Vercel.')
t=y
flowbox(0,t,CW,57,'Presentation','React 19, React Router 7, Tailwind CSS 4 and Lucide icons; built with Vite 8.')
arrow([(CW/2,t+57),(CW/2,t+82)])
flowbox(0,t+82,CW,66,'Application services','Supabase Auth and JavaScript client; PostgreSQL RPCs for membership and roles; TypeScript Edge Functions for DNS verification.')
arrow([(CW/2,t+148),(CW/2,t+173)])
flowbox(0,t+173,CW,66,'Persistence','PostgreSQL stores records and relationships. Private student-files and organisation-files buckets store uploaded files. RLS and RPC checks enforce access.')
y=t+252
small('Figure 2. Managed backend architecture. Most operations use Supabase APIs directly; the project does not require a separate custom application server.')
sub('Student workflow')
t=y
for xx,title,body in [(0,'1  Sign in','Register or recover an account'),(176,'2  Build the vault','Add certificates and projects'),(352,'3  Share work','Join an organisation and groups')]:
    flowbox(xx,t,147,78,title,body)
arrow([(147,t+39),(176,t+39)]);arrow([(323,t+39),(352,t+39)])
y=t+90
small('Figure 3. The main journey from account access to personal records and shared portfolio views.')
sub('Saving an item')
para('The browser validates required fields, file types and size, then uploads the file to the student\'s folder. It saves the related database row and refreshes the collection. A project also saves a cover image and technology-role rows. File storage and row writes are separate operations, so they do not form one database transaction.')
small('Source organisation: pages hold the screens, components provide shared UI and group views, AuthContext manages sessions, lib contains client helpers, and SQL migrations define backend rules.')

# 04 Personal account and certificates.
page('Accounts and certificates','03  PERSONAL VAULT')
para('<b>Account access.</b> Students register with name, department, email and password. Supabase manages sign-in, sessions, sign-out and the email confirmation flow; a signup trigger creates the student profile from registration metadata. Protected routes require a session. Forgotten-password requests send a recovery link, with dedicated handling for invalid or expired redirects.')
para('<b>Certificate collection.</b> A record includes title, issuer, issue date, category, an optional description and its uploaded PDF or image. Categories belong to the student and can be reused. Records appear as books; opening one shows the document and its details. Students can download the file or delete the record.')
figure(crop('certificates',(307,208,1463,763)),'Figure 4. The certificate bookshelf turns each stored achievement into a selectable book.',height=239)
sub('Profile and contact settings')
para('Personal settings update the first name, last name and department, with department suggestions and a refresh action. A unique, copyable eight-digit Student ID identifies the student in invitations; the internal account key remains a UUID. Contact settings add or remove multiple phone numbers. Security settings update the password with confirmation and visibility controls.')
small('Email and phone numbers remain private in organisation member portfolios. Passwords are handled through Supabase Auth rather than stored in the application\'s student table.')

# 05 Projects and interaction design.
page('Projects and interface design','04  PROJECT COLLECTION')
para('The project form records a title, description, start and end dates, a destination link, a cover photo and an attached deliverable. Students can add several technology-role pairs to explain both the tools used and their contribution. The current form requires a cover, a deliverable and an HTTP or HTTPS destination.')
figure(crop('projects',(307,211,1458,717)),'Figure 5. A project combines a real cover image, timeline, contribution, technology and links.',height=220)
para('<b>Project actions.</b> Students open the destination, view or download the deliverable through a signed URL, expand project details, edit the destination link and delete a project. Deletion cascades to its technology rows; the frontend also requests deletion of the associated files.')
table(['Attachment','Accepted formats','Limit'],[
    ['Certificate','PDF, JPG, JPEG, PNG','10 MB'],
    ['Project deliverable','PDF, ZIP, JPG, JPEG, PNG','10 MB'],
    ['Project cover and organisation logo','JPG, JPEG, PNG','10 MB'],
    ['Organisation verification evidence','PDF, JPG, JPEG, PNG','10 MB'],
],[177,251,CW-428],9.4)
sub('Interface approach')
para('Deep teal surfaces, peach actions, lavender accents and Georgia headings give the application a quiet academic character. Books and real project covers make records recognisable. On smaller screens, navigation and forms reflow, and the certificate reader switches from a spread to separate pages. Labels, keyboard focus, loading messages and empty states support everyday use.',gap=5)

# 06 Organisations, roles, groups and selected sharing.
page('Organisations and groups','05  SHARED SPACES')
para('Students register a college, university or company through a three-step form: type, details, then review. It collects official contact and website details, an optional logo and the relevant institution or company information. Organisation profiles can be viewed and updated by authorised managers.')
para('Students join through an invite code, a name search or an accepted in-app invitation. Search results include member counts and verification status, and duplicate names remain separate results. Owners and administrators invite existing accounts by email or Student ID, cancel invitations and rotate join codes. Joining shares the member\'s name, department, full portfolio and files with fellow members; personal email and phone numbers stay private.')
table(['Role','Authority'],[
    ['Owner','Rename or delete the organisation, assign roles, manage members and groups, and reset invite codes. Cannot leave or be demoted.'],
    ['Administrator','Invite or remove ordinary members, reset codes and manage groups. Cannot promote members or remove an owner or another administrator.'],
    ['Member','Browse shared portfolios, join groups, respond to invitations and leave the organisation.'],
    ['Group Head','Lead one group and edit its description. This does not grant organisation administrator powers.'],
],[104,CW-104],9.5)
para('<b>Groups.</b> Managers create named groups with descriptions, assign or reassign a Group Head, invite existing organisation members and delete groups. Members can also self-join, accept or decline invitations, choose their own certificates and projects to display, update that selection or leave. A Group Head must be reassigned before leaving or being removed. Selecting a roster name opens that person\'s group work; selecting your own name opens the checklist.',gap=8)
figure(crop('group-sharing',(320,579,1439,928)),'Figure 6. The sharing checklist selects which personal records appear in a group.',height=156)
small('Group selection curates the group view; it does not narrow the full portfolio access already granted to the parent organisation. Deleting an organisation removes the shared space and memberships, while personal portfolio records remain.',gap=0)

# 07 Verification and the independent platform admin role.
page('Organisation verification','06  TRUST AND REVIEW')
para('Verification separates domain ownership from institutional or company identity. An organisation is marked verified when domain ownership is accepted and identity is approved. Other overall states are unverified, pending, rejected and suspended.')
sub('Domain and identity checks')
para('An owner or administrator generates a token, adds the supplied DNS TXT record and requests a check. Edge Functions authenticate the manager, normalise the exact domain and compare the DNS result with the stored token hash. Attempts have expiry and status fields. Duplicate claims and parent/subdomain relationships are checked; proving a subdomain does not establish ownership of its parent.')
para('For identity review, a manager submits an official document or supporting webpage, registration reference and notes. A manual fallback supports organisations that cannot complete the normal domain route. The status screen shows domain attempts, identity requests and review feedback so managers can follow up or resubmit.')
figure(crop('admin',(307,210,1444,809)),'Figure 7. The platform review screen groups organisation status, evidence and administrative decisions.',height=254)
sub('Platform review')
para('Platform administrators use a separate allow-list and review dashboard. They filter the queue, inspect evidence through signed links, add review notes and approve, reject, suspend, reinstate or revoke a domain claim. Direct approval can create a manual review record and accept domain ownership where the administrator chooses that route. Organisation ownership alone does not grant these powers.',gap=5)
small('The badge represents Student Vault\'s organisation review. It does not independently verify each certificate, project claim or university enrolment.',gap=0)

# 08 Core relational model.
page('Portfolio relational design','07  ER MODEL AND SCHEMA')
small('Seventeen application tables support the current features. TECHNOLOGY is retained as an unused archive; technology names now live in USES. The diagrams show selected attributes.',gap=12)
core_er()
table(['Relation','Key and stored information'],[
    ['STUDENT','PK student_id (UUID); unique email and eight-digit student_code; first name, last name and department.'],
    ['STUDENT_PHONE','Composite PK (student_id, phone); each phone row belongs to one student.'],
    ['CATEGORY','Composite PK (student_id, category_name); categories are scoped to their owner.'],
    ['CERTIFICATE','PK certificate_id; owner, category, title, issuer, issue date, description and file path.'],
    ['PROJECT','PK project_id; owner, title, description, date range, deliverable path, cover path and destination URL.'],
    ['USES','Composite PK (project_id, technology_name); stores the role for that project and technology.'],
],[127,CW-127],9.2)
small('The composite certificate category FK includes student_id, so the category must belong to the certificate owner. Project duration is derived from dates rather than stored.',gap=0)

# 09 Communities relational model.
page('Shared space relational design','08  ER MODEL AND SCHEMA')
community_er()
para('<b>Membership and invitations.</b> ORGANISATION stores its identity, owner, invite code and verification summary. ORGANISATION_MEMBER and ORGANISATION_INVITATION use (organisation_id, student_id) as their keys; invitations are separate from active membership. Owner and inviter fields reference STUDENT.',size=10.5,leading=14.4)
para('<b>Groups and selected work.</b> ORGANISATION_GROUP uses a UUID. ORGANISATION_GROUP_MEMBER and ORGANISATION_GROUP_INVITATION are keyed by (group_id, student_id). Selected certificates and projects are keyed by (group_id, certificate_id) and (group_id, project_id). Composite FKs include student_id to reference the group membership and original item, so students can select only their own work.',size=10.5,leading=14.4)
small('A group member must already belong to that organisation: (group_id, organisation_id) references the group, and (organisation_id, student_id) references organisation membership. The same parent checks apply to group invitations; invited_by separately references STUDENT. A partial unique index allows at most one Group Head per group.',gap=0)

# 10 Verification relations and honest normalisation discussion.
page('Verification data and normalisation','09  DATABASE DESIGN')
verification_er()
table(['Relation','Purpose and main data'],[
    ['DOMAIN_VERIFICATION','PK verification_id; domain, hashed token, method, attempt status, expiry, creator and timestamps.'],
    ['ORGANISATION_VERIFICATION','PK request_id; organisation, submitter, evidence, review mode, identity status, notes, reviewer and timestamps.'],
    ['PLATFORM_ADMIN','PK user_id, also FK to auth.users; platform review authorisation independent of organisation roles.'],
],[178,CW-178],9.2)
sub('Normalisation choices')
para('The core portfolio follows 3NF principles: phone numbers and technology-role pairs occupy separate rows, category identity is scoped to the student, and item details depend on their own keys. Junction tables resolve many-to-many student/organisation and student/group membership. Names are stored as first and last name, and project duration is calculated.',size=10.5,leading=14.4)
small('Some repetition is deliberate: organisation_id enables composite parent-membership checks, while organisation status fields summarise verification history and are maintained by backend functions. These choices mean not every table is strictly 3NF.',gap=0)

# 11 Integrity, access control, SQL and deployment.
page('Integrity security and SQL','10  DATABASE IMPLEMENTATION')
para('<b>Integrity rules.</b> Primary and unique keys reject duplicate membership, selected-item and technology rows. CHECK constraints restrict roles, status values, description lengths and project end dates. The student code is unique, eight digits and immutable; generation uses an advisory transaction lock. Cascades remove dependent relational rows, while category deletion is restricted when certificates still reference it.')
para('<b>Access control.</b> All 18 public tables in the inspected live database have RLS enabled, including the legacy archive. Personal records use owner policies; USES checks the parent project. Organisation, group and verification tables are accessed through authorised RPCs, with direct client table access revoked. Security-definer functions check the caller and use a fixed search path. Platform administrator checks are separate from organisation roles.')
para('<b>Private files.</b> Both storage buckets are private and enforce a 10 MB limit. Storage policies check the bucket, path and owner or shared membership. Document links generally expire after 60 seconds; project covers in the personal view use one-hour links. Previously issued links remain usable until expiry even if membership changes.')
sub('Representative database operations')
code='''-- Read your own recent projects; RLS enforces ownership.
select title, start_date, end_date
from public.project
order by start_date desc;

-- Open a shared portfolio through a checked RPC.
select public.member_portfolio(target => :student_uuid);

-- Read the group's selected work through its checked RPC.
select public.group_portfolio(
  group_id => :group_uuid, target => :student_uuid
);'''
c.setFillColor(PALE);c.rect(M,H-y-163,CW,163,stroke=0,fill=1)
for i,line in enumerate(code.splitlines()):
    c.setFont('Mono',9.2);c.setFillColor(INK);c.drawString(M+12,H-y-18-i*12.6,line)
y+=178
small('SQL examples illustrate the application\'s read paths. Colon-prefixed values are parameters to bind in a client or SQL tool, not literal UUIDs.')
sub('Deployment and configuration')
para('Vite builds the frontend bundle. The browser receives the Supabase project URL and publishable client key through VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. RLS and RPC permissions remain the data boundary. The base schema and ordered migrations configure tables, triggers, functions and Storage policies; server credentials used by Edge Functions stay outside the browser.',gap=0,size=10.5,leading=14.4)

# 12 Validation, limits, conclusion, references.
page('Validation and conclusion','11  RESULTS AND NEXT STEPS')
para('Validation combined live feature checks, a read-only inspection of the applied database schema and the repository\'s existing tests.')
table(['Check','Result and coverage'],[
    ['Unit tests','9 passed: domain and URL normalisation, invalid domains, recovery redirects, password matching, file types and the 10 MB boundary.'],
    ['Organisation regression','Passed: roles, invitations, membership changes, directory privacy, code rotation and shared-file isolation.'],
    ['Group regression','Passed: creation, invitations, Group Heads, self-join, selected sharing, access boundaries and cleanup.'],
    ['Name search regression','Passed: duplicate names, safe result fields, member counts, joining and sign-in checks.'],
    ['Verification regression','Passed: domain claims, subdomain isolation, replay protection, two-stage review, administrator access and storage RLS.'],
    ['Live inspection','Sign-in, dashboard, certificate reader, project collection, organisation/group views, sharing checklist and review queue opened successfully.'],
],[124,CW-124],9.3)
small('Database regression scripts run in an isolated PGlite database with mocked Auth and Storage schemas. They validate SQL rules and permissions; they are not production load tests or end-to-end tests of DNS and email delivery.')
sub('Current limitations and improvements')
para('Direct loading of /certificates returned a hosting 404 during inspection, although in-app navigation worked. The deployment needs a single-page application fallback so nested routes and recovery links resolve reliably. Certificate metadata and most project fields also need full edit forms. Saving uploads, records and technology rows involves multiple requests, so stronger rollback and cleanup would reduce partial saves and orphan files.',size=10.5,leading=14.4)
sub('Conclusion')
para('Student Vault provides one place to maintain academic evidence and present it within organisations and groups. Its main DBMS contribution is the combination of owner-scoped records, composite relationship constraints, checked stored procedures and private file access. The implemented features cover personal collection management, shared portfolio viewing and organisation verification within a consistent interface.',size=10.5,leading=14.4)
sub('References')
small('Student Vault source repository: <link href="https://github.com/PrimeKartik/StudentVault" color="#112c31">github.com/PrimeKartik/StudentVault</link><br/>Live application: <link href="https://student-vault-rho.vercel.app/" color="#112c31">student-vault-rho.vercel.app</link><br/>Primary implementation sources: database.sql, migrations/, supabase/functions/, src/ and tests/.<br/>Structural reference: JKLU Connect DBMS Project Report, supplied course report.<br/>Screenshots and applied schema reviewed on 30 November 2026.',gap=0)

check();footer();c.save()
(TMP/'page-manifest.json').write_text(json.dumps(page_manifest,indent=2),encoding='utf-8')
(TMP/'report-prose.txt').write_text('\n\n'.join(all_prose),encoding='utf-8')
print(json.dumps({'pdf':str(PDF),'pages':page_no,'prose_words':len(' '.join(all_prose).split()),'final_y':y},indent=2))
