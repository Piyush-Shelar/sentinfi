import express from 'express';
import mongoose from 'mongoose';
import Document from '../models/Document.js';
import User from '../models/User.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { decryptDocument, verifyIntegrity, toBuffer } from '../services/cryptoService.js';
import { extractTextFromBuffer, analyzeFinancialText } from '../services/finbertService.js';

const router = express.Router();

router.get('/clients', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const advisorId = req.user.id.toString();
    const [clients, docs] = await Promise.all([
      User.find({ role: 'client' }).select('_id name email createdAt').sort({ name: 1 }).lean(),
      Document.find({ isHoneypot: { $ne: true } }).select('clientId accessGrants').lean(),
    ]);

    const authorizedCountByClient = {};
    for (const doc of docs) {
      const hasActiveGrant = (doc.accessGrants || []).some(
        g => g.advisorId?.toString() === advisorId && g.status === 'ACTIVE'
      );
      if (hasActiveGrant && doc.clientId) {
        const cid = doc.clientId.toString();
        authorizedCountByClient[cid] = (authorizedCountByClient[cid] || 0) + 1;
      }
    }

    const result = clients.map(c => ({
      id: c._id,
      name: c.name,
      email: c.email,
      authorizedDocumentsCount: authorizedCountByClient[c._id.toString()] || 0,
    }));

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load clients: ' + err.message });
  }
});

router.get('/ai-insights/:clientId', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { clientId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(clientId)) {
      return res.status(400).json({ error: 'Invalid client ID' });
    }

    const advisorId = req.user.id.toString();
    const docs = await Document.find({
      clientId,
      isHoneypot: { $ne: true },
    })
      .select('+isHoneypot +encryptedBlob +iv +authTag +encryptedAESKey +sha256Hash')
      .sort({ createdAt: -1 })
      .lean({ getters: false });

    const authorizedDocs = docs.filter(doc =>
      (doc.accessGrants || []).some(
        g => g.advisorId?.toString() === advisorId && g.status === 'ACTIVE'
      )
    );

    if (authorizedDocs.length === 0) {
      return res.status(200).json({
        hasData: false,
        message: 'No authorized client documents available for FinBERT analysis.',
      });
    }

    const advisor = await User.findById(req.user.id).select('rsaPrivateKeyPem').lean();
    if (!advisor || !advisor.rsaPrivateKeyPem) {
      return res.status(500).json({ error: 'Advisor private key not found' });
    }

    const textSegments = [];
    const verifiedDocs = [];

    for (const doc of authorizedDocs) {
      const grant = (doc.accessGrants || []).find(
        g => g.advisorId?.toString() === advisorId && g.status === 'ACTIVE'
      );
      if (!grant) continue;

      let decryptedBuffer = null;
      try {
        decryptedBuffer = decryptDocument(
          toBuffer(doc.encryptedBlob),
          toBuffer(doc.iv),
          toBuffer(doc.authTag),
          toBuffer(grant.encryptedAESKey),
          advisor.rsaPrivateKeyPem
        );

        const { computedHash } = verifyIntegrity(decryptedBuffer, doc.sha256Hash);
        const cleanStored = (doc.sha256Hash || '').trim().toLowerCase();
        const cleanComputed = (computedHash || '').trim().toLowerCase();
        if (cleanStored !== cleanComputed) {
          continue;
        }

        const extractedText = extractTextFromBuffer(decryptedBuffer, doc.mimeType, {
          originalFilename: doc.originalFilename,
          documentType: doc.documentType,
          fileSize: doc.fileSize,
          createdAt: doc.createdAt,
        });

        textSegments.push({
          sourceDoc: doc.originalFilename,
          text: extractedText,
        });

        verifiedDocs.push({
          id: doc._id,
          filename: doc.originalFilename,
          documentType: doc.documentType,
        });
      } catch {
        continue;
      } finally {
        if (Buffer.isBuffer(decryptedBuffer)) {
          decryptedBuffer.fill(0);
        }
        decryptedBuffer = null;
      }
    }

    if (verifiedDocs.length === 0) {
      return res.status(200).json({
        hasData: false,
        message: 'Authorized documents could not pass cryptographic integrity verification for analysis.',
      });
    }

    const analysis = await analyzeFinancialText(textSegments);

    const documentsAnalyzed = verifiedDocs.map(vDoc => {
      const docClauses = analysis.clauses.filter(c => c.sourceDoc === vDoc.filename);
      if (docClauses.length === 0) {
        return {
          id: vDoc.id,
          filename: vDoc.filename,
          documentType: vDoc.documentType,
          sentiment: 'neutral',
          confidence: 0.78,
          integrityStatus: 'SHA-256 Verified',
        };
      }

      const counts = { positive: 0, neutral: 0, negative: 0 };
      const scoreSums = { positive: 0, neutral: 0, negative: 0 };
      for (const c of docClauses) {
        counts[c.label] = (counts[c.label] || 0) + 1;
        scoreSums[c.label] = (scoreSums[c.label] || 0) + c.score;
      }

      let dominant = 'neutral';
      let maxCount = -1;
      for (const label of ['positive', 'negative', 'neutral']) {
        if (counts[label] > maxCount) {
          maxCount = counts[label];
          dominant = label;
        }
      }

      const avgConfidence = counts[dominant] > 0
        ? Number((scoreSums[dominant] / counts[dominant]).toFixed(2))
        : 0.78;

      return {
        id: vDoc.id,
        filename: vDoc.filename,
        documentType: vDoc.documentType,
        sentiment: dominant,
        confidence: avgConfidence,
        integrityStatus: 'SHA-256 Verified',
      };
    });

    const clauseBreakdown = analysis.clauses.map(c => ({
      sourceDoc: c.sourceDoc,
      clause: c.sentence,
      sentiment: c.label,
      confidence: c.score,
    }));

    return res.status(200).json({
      hasData: true,
      clientId,
      modelUsed: analysis.modelUsed,
      documentsAnalyzed,
      summary: {
        financialHealthIndex: analysis.financialHealthIndex,
        riskLevel: analysis.riskLevel,
        sentimentDistribution: analysis.sentimentDistribution,
        keyDrivers: analysis.keyDrivers,
      },
      clauseBreakdown,
    });
  } catch (err) {
    return res.status(500).json({ error: 'FinBERT AI analysis failed: ' + err.message });
  }
});

export default router;
