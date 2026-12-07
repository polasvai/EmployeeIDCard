import React, { useState, useRef, useEffect } from 'react';
import {
  Type,
  UserCheck,
  Image,
  QrCode,
  Barcode,
  Square,
  Circle,
  Minus,
  Building2,
  PenTool,
  ImagePlus,
} from 'lucide-react';

const DYNAMIC_FIELD_GROUPS = [
  {
    title: 'Identity & Bangla Bio',
    fields: [
      { key: 'fullName', label: '{{fullName}}', fallback: 'FULL NAME', prefix: '' },
      {
        key: 'nameBangla',
        label: '{{nameBangla}} (বাংলা নাম)',
        fallback: 'পূর্ণ নাম (বাংলা)',
        prefix: '',
        fontFamily: 'Noto Sans Bengali',
        highlight: true,
      },
      { key: 'idNumber', label: '{{idNumber}}', fallback: 'EMP-1001', prefix: 'ID: ' },
      { key: 'bloodGroup', label: '{{bloodGroup}}', fallback: 'O+', prefix: 'BLOOD: ' },
      { key: 'gender', label: '{{gender}}', fallback: 'MALE', prefix: 'GEN: ' },
      { key: 'dateOfBirth', label: '{{dateOfBirth}}', fallback: '1998-05-12', prefix: 'DOB: ' },
      { key: 'nationalId', label: '{{nationalId}}', fallback: 'NID-98214', prefix: 'NID: ' },
      { key: 'nationality', label: '{{nationality}}', fallback: 'Bangladeshi', prefix: 'NAT: ' },
      { key: 'religion', label: '{{religion}}', fallback: 'Islam', prefix: 'Religion: ' },
      { key: 'district', label: '{{district}}', fallback: 'Dhaka', prefix: 'DIST: ' },
    ],
  },
  {
    title: 'Family Details',
    fields: [
      { key: 'fatherName', label: '{{fatherName}} (পিতার নাম)', fallback: 'Father Name', prefix: 'Father: ' },
      { key: 'motherName', label: '{{motherName}} (মাতার নাম)', fallback: 'Mother Name', prefix: 'Mother: ' },
      { key: 'spouseName', label: '{{spouseName}}', fallback: 'Spouse Name', prefix: 'Spouse: ' },
      { key: 'maritalStatus', label: '{{maritalStatus}}', fallback: 'Single', prefix: '' },
    ],
  },
  {
    title: 'Organization / Role',
    fields: [
      { key: 'department', label: '{{department}}', fallback: 'Department', prefix: 'DEPT: ' },
      { key: 'designation', label: '{{designation}}', fallback: 'Designation / Role', prefix: '' },
      { key: 'roleType', label: '{{roleType}}', fallback: 'Full-Time Staff', prefix: '' },
      { key: 'campus', label: '{{campus}}', fallback: 'Main Campus', prefix: 'CAMPUS: ' },
      { key: 'reportingManager', label: '{{reportingManager}}', fallback: 'Supervisor', prefix: 'REP: ' },
      { key: 'joiningDate', label: '{{joiningDate}}', fallback: '2023-01-15', prefix: 'JOINED: ' },
      { key: 'validThru', label: '{{validThru}}', fallback: '2028-12-31', prefix: 'EXP: ' },
    ],
  },
  {
    title: 'Contact & Emergency',
    fields: [
      { key: 'phone', label: '{{phone}}', fallback: '+880 1700-000000', prefix: 'TEL: ' },
      { key: 'email', label: '{{email}}', fallback: 'user@domain.com', prefix: '' },
      { key: 'emergencyContactName', label: '{{emergencyContactName}}', fallback: 'Guardian Name', prefix: 'CONTACT: ' },
      { key: 'emergencyContactRelation', label: '{{emergencyContactRelation}}', fallback: 'Father', prefix: 'REL: ' },
      { key: 'emergencyPhone', label: '{{emergencyPhone}}', fallback: '+880 1700-000999', prefix: 'EMERGENCY: ' },
      { key: 'address', label: '{{address}}', fallback: 'Dhaka, Bangladesh', prefix: '' },
      { key: 'rfid', label: '{{rfid}}', fallback: 'RFID-881920', prefix: 'CHIP: ' },
    ],
  },
];

export default function ElementToolbar({ onAddElement, orientation }) {
  const isLandscape = orientation !== 'portrait';
  const [dynamicOpen, setDynamicOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 120, left: 16, maxHeight: 420 });
  const [qrMenuPos, setQrMenuPos] = useState({ top: 120, left: 16 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const qrBtnRef = useRef(null);
  const qrMenuRef = useRef(null);

  useEffect(() => {
    if (!dynamicOpen) return;

    const updatePosition = () => {
      if (btnRef.current) {
        const rect = btnRef.current.getBoundingClientRect();
        const menuWidth = 272;
        const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
        const top = rect.bottom + 6;
        const maxHeight = Math.min(460, Math.max(200, window.innerHeight - top - 16));
        setMenuPos({
          top,
          left: Math.min(Math.max(8, rect.left), maxLeft),
          maxHeight,
        });
      }
    };

    updatePosition();

    const handleClickOutside = (e) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target) &&
        btnRef.current &&
        !btnRef.current.contains(e.target)
      ) {
        setDynamicOpen(false);
      }
    };

    window.addEventListener('resize', updatePosition);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [dynamicOpen]);

  useEffect(() => {
    if (!qrOpen) return;

    const updateQrPos = () => {
      if (qrBtnRef.current) {
        const rect = qrBtnRef.current.getBoundingClientRect();
        const menuWidth = 272;
        const maxLeft = Math.max(8, window.innerWidth - menuWidth - 8);
        setQrMenuPos({
          top: rect.bottom + 6,
          left: Math.min(Math.max(8, rect.left), maxLeft),
        });
      }
    };

    updateQrPos();

    const handleClickOutside = (e) => {
      if (
        qrMenuRef.current &&
        !qrMenuRef.current.contains(e.target) &&
        qrBtnRef.current &&
        !qrBtnRef.current.contains(e.target)
      ) {
        setQrOpen(false);
      }
    };

    window.addEventListener('resize', updateQrPos);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      window.removeEventListener('resize', updateQrPos);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [qrOpen]);

  const handleAddText = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'text',
      content: 'NEW TEXT LABEL',
      x: isLandscape ? 350 : 150,
      y: isLandscape ? 200 : 300,
      width: 400,
      height: 40,
      fontSize: 28,
      fontFamily: 'Inter',
      fontStyle: 'bold',
      fill: '#1e293b',
      align: 'left',
      locked: false,
      visible: true,
    });
  };

  const handleAddDynamic = (fieldKey, label, prefix = '', fontFamily = 'Inter') => {
    setDynamicOpen(false);
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'dynamicText',
      fieldKey,
      prefix,
      fallback: label,
      x: isLandscape ? 350 : 150,
      y: isLandscape ? 260 : 360,
      width: 450,
      height: 40,
      fontSize: 26,
      fontFamily,
      fontStyle: 'normal',
      fill: '#0f172a',
      align: 'left',
      locked: false,
      visible: true,
    });
  };

  const handleAddPhoto = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'photo',
      fieldKey: 'photoUrl',
      x: isLandscape ? 60 : 180,
      y: isLandscape ? 160 : 160,
      width: 250,
      height: 320,
      borderRadius: 16,
      borderWidth: 4,
      borderColor: '#94a3b8',
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  const handleAddCompanyLogo = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'companyLogo',
      fieldKey: 'organizationLogoUrl',
      src: '',
      x: isLandscape ? 40 : 254,
      y: isLandscape ? 24 : 30,
      width: 110,
      height: 110,
      borderRadius: 8,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  const handleAddSignature = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'signature',
      fieldKey: 'signatorySignatureUrl',
      src: '',
      x: isLandscape ? 720 : 360,
      y: isLandscape ? 490 : 860,
      width: 220,
      height: 80,
      borderRadius: 0,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  const handleAddCustomPhoto = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'image',
      src: '',
      x: isLandscape ? 380 : 210,
      y: isLandscape ? 200 : 400,
      width: 200,
      height: 200,
      borderRadius: 8,
      opacity: 1,
      locked: false,
      visible: true,
    });
  };

  const handleAddQr = (qrMode = 'verify') => {
    setQrOpen(false);
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'qrCode',
      qrMode,
      fieldKey: 'idNumber',
      x: isLandscape ? 780 : 230,
      y: isLandscape ? 380 : 700,
      width: 160,
      height: 160,
      darkColor: '#000000',
      lightColor: '#ffffff',
      locked: false,
      visible: true,
    });
  };

  const handleAddBarcode = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'barcode',
      fieldKey: 'idNumber',
      barcodeType: 'CODE128',
      x: isLandscape ? 260 : 70,
      y: isLandscape ? 400 : 750,
      width: 500,
      height: 110,
      showText: true,
      lineColor: '#000000',
      locked: false,
      visible: true,
    });
  };

  const handleAddRect = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'shape',
      shapeType: 'rect',
      x: 0,
      y: 0,
      width: isLandscape ? 1011 : 638,
      height: 80,
      fill: '#1e40af',
      cornerRadius: 0,
      locked: false,
      visible: true,
    });
  };

  const handleAddCircle = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'shape',
      shapeType: 'circle',
      x: 200,
      y: 200,
      width: 140,
      height: 140,
      fill: '#f59e0b',
      locked: false,
      visible: true,
    });
  };

  const handleAddLine = () => {
    onAddElement({
      id: `elem-${Date.now()}`,
      type: 'shape',
      shapeType: 'line',
      x: 350,
      y: 350,
      width: 400,
      height: 2,
      stroke: '#cbd5e1',
      strokeWidth: 3,
      locked: false,
      visible: true,
    });
  };

  return (
    <>
      <div className="bg-slate-900 border-b border-slate-800 p-2 sm:p-3 flex items-center gap-1.5 sm:gap-2 text-xs overflow-x-auto no-scrollbar whitespace-nowrap shrink-0">
        <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px] mr-1">
          Add Element:
        </span>

        <button
          onClick={handleAddText}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
        >
          <Type className="w-3.5 h-3.5 text-indigo-400" />
          <span>Static Text</span>
        </button>

        {/* Dynamic Field Dropdown Trigger */}
        <button
          ref={btnRef}
          type="button"
          onClick={() => setDynamicOpen((v) => !v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors shrink-0 ${
            dynamicOpen
              ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30'
              : 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border-indigo-500/30'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Dynamic Field &#9662;</span>
        </button>

        <button
          onClick={handleAddPhoto}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Dynamic Cardholder Portrait Frame"
        >
          <Image className="w-3.5 h-3.5 text-blue-400" />
          <span>Photo Frame</span>
        </button>

        <button
          onClick={handleAddCompanyLogo}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Add Company Logo with Transparency Control"
        >
          <Building2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>Company Logo</span>
        </button>

        <button
          onClick={handleAddSignature}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Add Authorized Signature with Transparency Control"
        >
          <PenTool className="w-3.5 h-3.5 text-rose-400" />
          <span>Signature</span>
        </button>

        <button
          onClick={handleAddCustomPhoto}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Add Custom Photo / Seal / Watermark with Transparency Control"
        >
          <ImagePlus className="w-3.5 h-3.5 text-teal-400" />
          <span>Add Photo</span>
        </button>

        <button
          ref={qrBtnRef}
          type="button"
          onClick={() => {
            setDynamicOpen(false);
            setQrOpen((v) => !v);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors shrink-0 ${
            qrOpen
              ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg shadow-emerald-600/30'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 text-emerald-400" />
          <span>QR Code &#9662;</span>
        </button>

        <button
          onClick={handleAddBarcode}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
        >
          <Barcode className="w-3.5 h-3.5 text-amber-400" />
          <span>Barcode (1D)</span>
        </button>

        <div className="h-5 w-px bg-slate-800 mx-1 shrink-0" />

        {/* Shapes */}
        <button
          onClick={handleAddRect}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Header / Footer Bar"
        >
          <Square className="w-3.5 h-3.5 text-purple-400" />
          <span>Rect</span>
        </button>

        <button
          onClick={handleAddCircle}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Circle Accent"
        >
          <Circle className="w-3.5 h-3.5 text-pink-400" />
          <span>Circle</span>
        </button>

        <button
          onClick={handleAddLine}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
          title="Divider Line"
        >
          <Minus className="w-3.5 h-3.5 text-slate-400" />
          <span>Line</span>
        </button>
      </div>

      {/* QR Code Type Selector Dropdown */}
      {qrOpen && (
        <div
          ref={qrMenuRef}
          style={{
            top: `${qrMenuPos.top}px`,
            left: `${qrMenuPos.left}px`,
          }}
          className="fixed w-[272px] flex flex-col bg-slate-800 border border-slate-600 rounded-xl shadow-2xl py-2 z-[9999] divide-y divide-slate-700/60 text-xs"
        >
          <span className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
            Select QR Code Type
          </span>
          <button
            type="button"
            onClick={() => handleAddQr('verify')}
            className="w-full text-left px-3 py-2 hover:bg-slate-700 transition-colors space-y-0.5"
          >
            <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>Live ID Verification QR</span>
            </div>
            <p className="text-[11px] text-slate-400 whitespace-normal leading-snug">
              Opens live website verification with ID validity &amp; company profile.
            </p>
          </button>
          <button
            type="button"
            onClick={() => handleAddQr('vcard')}
            className="w-full text-left px-3 py-2 hover:bg-slate-700 transition-colors space-y-0.5"
          >
            <div className="font-semibold text-indigo-300 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>vCard Contact QR (Save Number)</span>
            </div>
            <p className="text-[11px] text-slate-400 whitespace-normal leading-snug">
              Encodes Name, Phone Number, Designation &amp; Company so phones prompt to save contact.
            </p>
          </button>
        </div>
      )}

      {/* Strictly Vertical Up-Down Dropdown Rendered Outside overflow-x-auto */}
      {dynamicOpen && (
        <div
          ref={menuRef}
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            maxHeight: `${menuPos.maxHeight}px`,
          }}
          className="fixed w-[272px] flex flex-col overflow-y-auto overflow-x-hidden whitespace-normal bg-slate-800 border border-slate-600 rounded-xl shadow-2xl py-2 z-[9999] divide-y divide-slate-700/60 text-xs"
        >
          {DYNAMIC_FIELD_GROUPS.map((group) => (
            <div key={group.title} className="py-1 flex flex-col w-full">
              <span className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                {group.title}
              </span>
              {group.fields.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() =>
                    handleAddDynamic(f.key, f.fallback, f.prefix, f.fontFamily || 'Inter')
                  }
                  className={`block w-full text-left px-3 py-1.5 hover:bg-slate-700 transition-colors break-words whitespace-normal leading-snug ${
                    f.highlight ? 'text-indigo-300 font-medium' : 'text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
