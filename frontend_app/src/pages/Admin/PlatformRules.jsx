import React, { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FileText, Plus, Trash2, Eye, X, Search, Calendar, AlertCircle, CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'react-toastify';
import AdminSidebar from '../Admin/adminSidebar';
import { AdminHeader } from '../Admin/adminHeader';
import { CreateAdminPlatformRule, getAdminPlatformRules } from '../../services/LoginService';

// Validation Schema
const schema = yup.object().shape({
  title: yup.string().required('Title is required'),
  version: yup.string().required('Version is required'),
  content: yup.object().shape({
    rules: yup.array().of(
      yup.object().shape({
        id: yup.string().required('Rule ID is required'),
        title: yup.string().required('Rule title is required'),
        description: yup.string().required('Description is required'),
      })
    ).min(1, 'At least one rule is required')
  })
});

const formatDate = (iso) => {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

function PlatformRules(){
  const [platformRules, setPlatformRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const TERMS_PER_PAGE = 8;

  const { register, control, handleSubmit, formState: { errors, isSubmitting }, reset, watch } = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      title: '',
      version: '',
      content: {
        rules: [
          { 
            id: '', 
            title: '', 
            description: '' 
          }
        ]
      }
    }
  });

  const { fields: ruleFields, append: appendRule, remove: removeRule } = useFieldArray({
    control,
    name: 'content.rules'
  });

  const fetchPlatformRules = async () => {
    setLoading(true);
    try {
      const response = await getAdminPlatformRules();
      setPlatformRules(response.data || []);
    } catch (error) {
      console.log(error);
      toast.error('Failed to load platform rules');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlatformRules();
  }, []);

  const onSubmit = async (data) => {
    try {
      const processedData = {
        ...data,
        content: {
          rules: data.content.rules.map(rule => ({
            ...rule
          }))
        }
      };

      await CreateAdminPlatformRule(processedData);
      toast.success('Platform Rules created successfully!');
      reset();
      setShowForm(false);
      fetchPlatformRules();
    } catch (error) {
      console.log(error);
      toast.error('Failed to create platform rules');
    }
  };

  const filteredTerms = platformRules.filter((term) =>
    term.title?.toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.ceil(filteredTerms.length / TERMS_PER_PAGE);

  const paginatedTerms = filteredTerms.slice(
    (currentPage - 1) * TERMS_PER_PAGE,
    currentPage * TERMS_PER_PAGE
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <AdminSidebar />

      <div className="flex-1 ml-64 flex flex-col">
        <AdminHeader />

        <main className="p-8 max-w-7xl mx-auto w-full">
          {/* Create Form Modal */}
          {showForm && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-gradient-to-b from-slate-800 to-slate-900 w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-700/50 max-h-[90vh] flex flex-col">
                <div className="p-6 border-b border-slate-700/50 flex justify-between items-center flex-shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-600/20 rounded-lg">
                      <FileText className="text-purple-400" size={20} />
                    </div>
                    <h2 className="text-xl font-semibold text-white">Create Platform Rules</h2>
                  </div>
                  <button 
                    onClick={() => setShowForm(false)}
                    className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
                  >
                    <X className="text-gray-400 hover:text-white" size={20} />
                  </button>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto flex-1">
                  {/* Basic Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-slate-300 text-sm font-medium mb-2">
                        Title <span className="text-red-400">*</span>
                      </label>
                      <input
                        {...register('title')}
                        type="text"
                        placeholder="e.g., Platform Rules"
                        className="w-full px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
                      />
                      {errors.title && (
                        <p className="mt-1 text-sm text-red-400">{errors.title.message}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-300 text-sm font-medium mb-2">
                        Version <span className="text-red-400">*</span>
                      </label>
                      <input
                        {...register('version')}
                        type="text"
                        placeholder="e.g., 1.0"
                        className="w-full px-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
                      />
                      {errors.version && (
                        <p className="mt-1 text-sm text-red-400">{errors.version.message}</p>
                      )}
                    </div>
                  </div>

                  {/* Rules */}
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-white">Rules</h3>
                      <button
                        type="button"
                        onClick={() => appendRule({ id: '', title: '', description: ''})}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-purple-600/20 hover:bg-purple-600 border border-purple-600/30 hover:border-purple-600 text-purple-400 hover:text-white text-sm font-medium transition-all"
                      >
                        <Plus size={16} />
                        Add Rule
                      </button>
                    </div>

                    <div className="space-y-6">
                      {ruleFields.map((field, ruleIndex) => (
                        <RuleSection
                          key={field.id}
                          ruleIndex={ruleIndex}
                          register={register}
                          control={control}
                          errors={errors}
                          removeRule={removeRule}
                          canRemove={ruleFields.length > 1}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-6 border-t border-slate-700/50 flex justify-end gap-3 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit(onSubmit)}
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-purple-600/20"
                  >
                    {isSubmitting ? 'Creating...' : 'Create Rules'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* View Details Modal */}
          {selectedTerm && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
              <div className="bg-gradient-to-b from-slate-800 to-slate-900 w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-700/50 max-h-[90vh] flex flex-col">
                <div className="p-6 border-b border-slate-700/50 flex justify-between items-center flex-shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-purple-600/20 rounded-lg">
                      <FileText className="text-purple-400" size={20} />
                    </div>
                    <h2 className="text-xl font-semibold text-white">Platform Rules Details</h2>
                  </div>
                  <button 
                    onClick={() => setSelectedTerm(null)}
                    className="p-2 hover:bg-slate-700/50 rounded-lg transition-colors"
                  >
                    <X className="text-gray-400 hover:text-white" size={20} />
                  </button>
                </div>

                <div className="p-6 space-y-6 overflow-y-auto flex-1">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
                      <h3 className="text-purple-400 font-semibold text-sm uppercase tracking-wide mb-3">
                        Title
                      </h3>
                      <p className="text-white text-lg font-medium">{selectedTerm.title}</p>
                    </div>

                    <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
                      <h3 className="text-purple-400 font-semibold text-sm uppercase tracking-wide mb-3">
                        Version
                      </h3>
                      <p className="text-white text-lg font-medium">{selectedTerm.version}</p>
                    </div>
                  </div>

                  <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
                    <h3 className="text-purple-400 font-semibold text-sm uppercase tracking-wide mb-4">
                      Rules
                    </h3>
                    <div className="space-y-5">
                      {selectedTerm.content?.rules?.map((rule, index) => (
                        <div key={index} className="bg-slate-900/50 rounded-lg p-5 border border-slate-700/20">
                          <div className="mb-4">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="px-3 py-1 bg-purple-600/20 text-purple-400 text-xs font-semibold rounded-full uppercase">
                                {rule.id}
                              </span>
                            </div>
                            <h4 className="text-white font-bold text-lg mb-2">{rule.title}</h4>
                            <p className="text-slate-300 leading-relaxed">{rule.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {selectedTerm.created_at && (
                    <div className="flex items-center gap-6 pt-4 border-t border-slate-700/30">
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="text-slate-500" size={16} />
                        <span className="text-slate-400">Created:</span>
                        <span className="text-slate-300 font-medium">
                          {formatDate(selectedTerm.created_at)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-6 border-t border-slate-700/50 flex justify-end flex-shrink-0">
                  <button
                    onClick={() => setSelectedTerm(null)}
                    className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-3 bg-purple-600/20 rounded-xl">
                <FileText className="text-purple-400" size={28} />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-white">
                  Platform Rules Management
                </h1>
                <p className="text-slate-400 text-sm mt-1">
                  Create and manage your platform rules
                </p>
              </div>
            </div>
          </div>

          {/* Search and Add Button */}
          <div className="bg-gradient-to-r from-slate-800/50 to-slate-900/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-5 mb-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  type="text"
                  placeholder="Search rules by title..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-12 pr-4 py-3 rounded-xl bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
                />
              </div>

              <button
                onClick={() => setShowForm(true)}
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-medium transition-all shadow-lg shadow-purple-600/20"
              >
                <Plus size={18} />
                <span>Add New Rules</span>
              </button>
            </div>

            <div className="flex gap-6 mt-5 pt-5 border-t border-slate-700/30">
              <div className="flex items-center gap-2 text-sm">
                <div className="w-2 h-2 rounded-full bg-purple-500"></div>
                <span className="text-slate-400">Total Rules:</span>
                <span className="text-white font-semibold">{platformRules.length}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                <span className="text-slate-400">Filtered Results:</span>
                <span className="text-white font-semibold">{filteredTerms.length}</span>
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-purple-600 border-t-transparent"></div>
              <p className="text-slate-400 mt-4">Loading rules...</p>
            </div>
          ) : (
            <>
              <div className="bg-gradient-to-b from-slate-800/50 to-slate-900/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-slate-800/80 border-b border-slate-700/50">
                      <tr>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Title
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Version
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Rules Count
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Created Date
                        </th>
                        <th className="px-6 py-4 text-center text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/30">
                      {paginatedTerms.length > 0 ? (
                        paginatedTerms.map((term) => (
                          <tr
                            key={term.id}
                            className="hover:bg-slate-800/40 transition-colors group"
                          >
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-purple-600/10 rounded-lg group-hover:bg-purple-600/20 transition-colors">
                                  <FileText className="text-purple-400" size={16} />
                                </div>
                                <span className="text-slate-200 font-medium">
                                  {term.title}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-slate-300">{term.version}</span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="px-3 py-1 bg-blue-600/20 text-blue-400 text-xs font-semibold rounded-full">
                                {term.content?.rules?.length || 0} rules
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2 text-slate-400">
                                <Calendar size={14} />
                                <span className="text-sm">{formatDate(term.created_at)}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                onClick={() => setSelectedTerm(term)}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600/20 hover:bg-purple-600 border border-purple-600/30 hover:border-purple-600 rounded-lg text-purple-400 hover:text-white text-sm font-medium transition-all"
                              >
                                <Eye size={16} />
                                <span>View Details</span>
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="5" className="px-6 py-12">
                            <div className="flex flex-col items-center justify-center text-center">
                              <div className="p-4 bg-slate-800 rounded-full mb-4">
                                <AlertCircle className="text-slate-600" size={32} />
                              </div>
                              <p className="text-slate-400 text-lg font-medium">No rules found</p>
                              <p className="text-slate-500 text-sm mt-1">
                                {search ? "Try adjusting your search" : "Create your first platform rules to get started"}
                              </p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
                  >
                    Previous
                  </button>

                  <div className="flex gap-1">
                    {[...Array(totalPages)].map((_, i) => (
                      <button
                        key={i}
                        onClick={() => setCurrentPage(i + 1)}
                        className={`px-4 py-2 rounded-lg font-medium transition-all ${
                          currentPage === i + 1
                            ? "bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-lg shadow-purple-600/30"
                            : "bg-slate-800 hover:bg-slate-700 text-slate-300"
                        }`}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>

                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors font-medium"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

// Rule Section Component
function RuleSection({ ruleIndex, register, errors, removeRule, canRemove }) {


  return (
    <div className="bg-slate-800/50 rounded-xl p-5 border border-slate-700/30">
      <div className="flex items-start justify-between mb-4">
        <h4 className="text-sm font-medium text-slate-300">Rule {ruleIndex + 1}</h4>
        {canRemove && (
          <button
            type="button"
            onClick={() => removeRule(ruleIndex)}
            className="p-1.5 hover:bg-slate-700/50 rounded-lg transition-colors"
          >
            <Trash2 className="text-red-400 hover:text-red-300" size={16} />
          </button>
        )}
      </div>

      <div className="space-y-4">
        {/* Rule ID */}
        <div>
          <label className="block text-slate-400 text-sm mb-1">
            Rule ID <span className="text-red-400">*</span>
          </label>
          <input
            {...register(`content.rules.${ruleIndex}.id`)}
            type="text"
            placeholder="e.g., acceptable-use"
            className="w-full px-3 py-2.5 rounded-lg bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
          />
          {errors.content?.rules?.[ruleIndex]?.id && (
            <p className="mt-1 text-sm text-red-400">
              {errors.content.rules[ruleIndex].id.message}
            </p>
          )}
        </div>

        {/* Rule Title */}
        <div>
          <label className="block text-slate-400 text-sm mb-1">
            Title <span className="text-red-400">*</span>
          </label>
          <input
            {...register(`content.rules.${ruleIndex}.title`)}
            type="text"
            placeholder="e.g., Acceptable Use"
            className="w-full px-3 py-2.5 rounded-lg bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all"
          />
          {errors.content?.rules?.[ruleIndex]?.title && (
            <p className="mt-1 text-sm text-red-400">
              {errors.content.rules[ruleIndex].title.message}
            </p>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="block text-slate-400 text-sm mb-1">
            Description <span className="text-red-400">*</span>
          </label>
          <textarea
            {...register(`content.rules.${ruleIndex}.description`)}
            rows={2}
            placeholder="Brief description of this rule..."
            className="w-full px-3 py-2.5 rounded-lg bg-slate-900/50 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:border-transparent transition-all resize-none"
          />
          {errors.content?.rules?.[ruleIndex]?.description && (
            <p className="mt-1 text-sm text-red-400">
              {errors.content.rules[ruleIndex].description.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default PlatformRules;